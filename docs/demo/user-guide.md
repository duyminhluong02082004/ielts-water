# Hướng dẫn sử dụng IELTS Water

Hướng dẫn này giúp Hội đồng và người dùng mới thử nhanh các luồng chính, chia theo từng nhóm người dùng.

- **Trước khi đọc:** hệ thống phải đang chạy. Cách cài đặt xem [Hướng dẫn cài đặt và khởi chạy](README.md).
- **Địa chỉ:** khi chạy local, mở `http://localhost:3000`.
- **Ảnh minh họa** lấy từ đợt kiểm thử chức năng QA-08 (03/12/2026, [kết quả đầy đủ](../evidence/functional-evaluation-qa08.md)). Giao diện hiện tại có thể khác ở vài chi tiết nhỏ.

## Tài khoản demo

Các tài khoản dưới đây có sẵn sau khi chạy `npm run demo:setup` trên máy local. Mật khẩu chung là giá trị `DEMO_PASSWORD` do người cài đặt tự đặt; repository không chứa mật khẩu.

| Nhóm người dùng | Tài khoản | Ghi chú |
|---|---|---|
| Người học | `demo.hocvien@example.test` | Có sẵn lịch sử học, từ vựng, buổi học với gia sư |
| Người học thứ hai | `demo.hocvien2@example.test` | Dùng để đấu Arena với người học thứ nhất |
| Gia sư | `demo.tutor.thuha@example.test`, `demo.tutor.ducminh@example.test`, `demo.tutor.hailinh@example.test` | Hồ sơ đã duyệt, có lịch dạy và thu nhập thử nghiệm |
| Ứng viên gia sư | `demo.ungvien@example.test` | Hồ sơ đang chờ duyệt |
| Quản trị viên | `demo.admin@example.test` | Toàn quyền khu vực quản trị |
| Kiểm duyệt viên | Không có sẵn | Quản trị viên cấp vai trò, xem [Kiểm duyệt viên](#kiểm-duyệt-viên) |
| Người học Premium | Không có sẵn | Chỉ có được khi mua qua payOS, xem [Người học có Premium](#người-học-có-premium) |

Nếu nhóm cung cấp một địa chỉ trình diễn riêng (môi trường chia sẻ), tài khoản ở đó do nhóm gửi riêng và có thể khác bảng trên.

> **Lần đăng nhập đầu tiên:** người học và gia sư demo sẽ được chuyển tới **Bài kiểm tra đầu vào** (`/placement`) và phải làm xong mới dùng được các trang khác. Xem [Bài kiểm tra đầu vào](#1-bài-kiểm-tra-đầu-vào). Tài khoản quản trị viên không bị chặn.

## Chức năng phụ thuộc cấu hình

Một số chức năng chỉ hoạt động khi máy chủ có cấu hình dịch vụ tương ứng. Khi thiếu, hệ thống báo "chưa khả dụng", không tạo kết quả giả.

| Chức năng | Cần |
|---|---|
| Giải thích bằng AI, chấm Writing và Speaking, AI Tutor, AI Coach | Google Gemini |
| Chấm phát âm, giọng giám khảo AI | Azure AI Speech |
| Tra nghĩa nhanh | DeepL |
| Thanh toán buổi học mới, mua Premium | payOS và địa chỉ HTTPS công khai |

---

## Khách truy cập (chưa đăng nhập)

**Làm được:**

- Xem trang chủ và danh sách bài của bốn kỹ năng: `/reading`, `/listening`, `/writing`, `/speaking`.
- Làm bài Reading ở các chế độ Exam, Practice và Study Mode. Làm bài Listening và viết bài Writing.
- Lưu từ vựng và ôn tập tại `/vocabulary`.
- Xem danh sách gia sư (`/tutors`) và hồ sơ gia sư.

**Giới hạn:**

- Bài làm và từ vựng của khách **chỉ lưu trong trình duyệt đang dùng**. Xoá dữ liệu trang web thì mất, và không xem được trên máy khác.
- Các chức năng sau cần đăng nhập (trang hiện lời mời đăng nhập):
  - AI Tutor và các chức năng AI.
  - Ghi âm Speaking.
  - Tiến độ (`/progress`), Arena, tham gia Community.
  - Đặt lịch gia sư, Premium.
- Trang quản trị báo "Trang này dành cho quản trị viên/đội kiểm duyệt".

**Đăng ký:** vào `/register`, nhập email và mật khẩu. Ở môi trường demo local, email không được gửi thật: mã xác minh 6 số được in trong log của API, và tài khoản mới đăng nhập được ngay. Quên mật khẩu: `/forgot-password`.

---

## Người học

Đăng nhập tại `/login` bằng `demo.hocvien@example.test`.

### 1. Bài kiểm tra đầu vào

Lần đầu đăng nhập, hệ thống chuyển tới `/placement`:

1. Chọn band mục tiêu.
2. Làm phần Reading (20 phút).
3. Làm phần Listening (âm thanh chỉ phát một lần).
4. Xem band ước tính.

Tổng thời gian khoảng 30 phút. Kết quả là điểm xuất phát cho kế hoạch học và theo dõi tiến bộ. Có thể đổi mục tiêu bất cứ lúc nào, từ trang Tiến độ. Làm lại bài thì phải đợi 14 ngày sau lần làm trước.

### 2. Luyện bốn kỹ năng

| Kỹ năng | Cách thử | Kết quả và phản hồi |
|---|---|---|
| **Reading** (`/reading`) | Chọn bài và phạm vi, rồi chọn **Exam** (tính giờ), **Practice** (có hỗ trợ) hoặc **Study Mode** (đọc hiểu, từ vựng của bài, giải thích câu) | Điểm, xem lại từng câu kèm bằng chứng trong bài, giải thích bằng AI, Paraphrase Map |
| **Listening** (`/listening`) | Chọn đề, làm theo phần hoặc **mock test** cả đề | Điểm, band ước tính, transcript, giải thích bằng AI |
| **Writing** (`/writing`) | Chọn đề Task 1 hoặc Task 2, viết bài, nộp | AI chấm band theo bốn tiêu chí và nhận xét. Lịch sử bài nộp ở `/writing/history` |
| **Speaking** (`/speaking`) | Chọn chủ đề Part 1, 2 hoặc 3, cho phép micro, ghi âm. Có **mock test** và **giám khảo AI** (`/speaking/examiner`) | Nghe lại bài nói, điểm phát âm (Azure), nhận xét bằng AI. Lịch sử ở `/speaking/history` |

![Giải thích Reading bằng AI](../evidence/screenshots/qa08-b-reading-ai.png)

![Writing được AI chấm](../evidence/screenshots/qa08-d-writing-ai.png)

### 3. AI Tutor

Bấm nút **cú mèo** ở góc màn hình để mở chat. AI Tutor biết bạn đang xem bài nào.

- **Trước khi nộp bài:** AI chỉ gợi ý cách tìm đáp án, không đưa đáp án.
- **Sau khi nộp:** AI giải thích đáp án và các câu làm sai.

### 4. Từ vựng

1. Lưu từ trong khi học Reading, ở Study Mode hoặc trang xem lại.
2. Mở `/vocabulary` để xem từ đã lưu. Có thể sắp xếp theo thư mục và bộ sưu tập.
3. Ôn các từ **đến hạn**. Hệ thống lên lịch ôn theo lặp lại ngắt quãng.

Khi đăng nhập, từ vựng được đồng bộ với tài khoản.

### 5. Kế hoạch học và tiến độ

- **Trang chủ:** chuỗi ngày học và kế hoạch học của tuần.
- **`/progress`:**
  - Tổng quan và kế hoạch tuần.
  - Tiến bộ band so với mục tiêu.
  - Lịch sử làm bài.
  - AI Coach (chỉ dành cho Premium).
- **`/progress/insights`:** phân tích dạng câu hỏi còn yếu.
- **Chuông thông báo:** từ vựng đến hạn ôn, kết quả chấm bài, đặt lịch, bình luận mới.
- **Thành tích:** `/community/achievements`.

![Trang tiến độ](../evidence/screenshots/qa08-g-progress.png)

### 6. Arena

1. Mở `/arena`.
2. Chọn **đấu xếp hạng** (tính Elo) hoặc **luyện tập** (không tính Elo).
3. Bấm vào trận. Muốn thử đấu thật, mở thêm một trình duyệt khác hoặc cửa sổ ẩn danh, đăng nhập `demo.hocvien2@example.test` rồi cùng vào trận.

Mỗi trận gồm 10 câu từ vựng. Ai đúng nhiều hơn thì thắng; nếu bằng nhau, xét thời gian trả lời. Xem bảng xếp hạng ở `/leaderboard` và xem lại từng trận.

![Arena](../evidence/screenshots/qa08-i-arena-question.png)

### 7. Community

Mở `/community` để làm các việc sau:

- Đăng bài, gắn thẻ.
- Bình luận, bình chọn "Hữu ích", lưu bài.
- **Báo cáo** bài viết hoặc bình luận vi phạm.

Hệ thống từ chối bài và bình luận có số điện thoại hoặc link nhắn tin (Zalo, Telegram, ...).

### 8. Tìm gia sư và đặt lịch

1. Mở `/tutors`, chọn gia sư, xem hồ sơ và giờ trống.
2. Chọn giờ, ghi chú (không được ghi thông tin liên lạc), bấm **Giữ chỗ và thanh toán**.
   - Cần payOS. Nếu máy chủ chưa bật thanh toán, trang báo thanh toán chưa sẵn sàng.
   - **Thanh toán bằng tiền thật**, chỉ thực hiện khi đã thống nhất với nhóm.
3. Xem các buổi học ở `/bookings`:
   - Huỷ buổi học (hoàn tiền đầy đủ nếu huỷ trước tối thiểu 24 giờ).
   - Mở link phòng học.
   - **Đánh giá** buổi đã học.
   - **Báo cáo sự cố** cho buổi vừa học.

Tài khoản `demo.hocvien` có sẵn: các buổi đã học và đã đánh giá, một buổi sắp tới, một buổi có khiếu nại đang mở. Các buổi này không cần payOS để thử huỷ, hoàn tiền hay đánh giá.

### 9. Tài khoản

- `/profile`: hồ sơ, ảnh đại diện.
- `/settings`:
  - Nhắc ôn từ vựng.
  - Phiên đăng nhập trên các thiết bị.
  - Tạm khoá hoặc xoá tài khoản.

---

## Người học có Premium

Premium là **quyền lợi của tài khoản người học**, không phải một vai trò riêng.

**Cách có Premium:**

1. Mở `/premium`.
2. Mua gói 30 ngày (10.000đ) qua payOS.
3. Quyền lợi bật khi payOS xác nhận thanh toán.

Chức năng này cần payOS và **dùng tiền thật**. Hệ thống không có cách nào khác để cấp Premium, nên seed demo không có tài khoản Premium.

**Quyền lợi:** nâng số lượt dùng AI trong 24 giờ, và mở khóa **AI Coach**. AI Coach là nhận xét và gợi ý học tập do AI viết, nằm ở trang `/progress`.

| Chức năng AI | Miễn phí | Premium |
|---|---|---|
| Giải thích Reading / Listening | 5 / 5 | 30 / 30 |
| Tin nhắn AI Tutor | 10 | 40 |
| Chấm Writing / Speaking | 1 / 1 | 10 / 10 |
| Paraphrase Map | 3 | 40 |
| Nâng cấp câu văn (Writing) | 5 | 30 |
| Câu hỏi nối tiếp của giám khảo AI | 6 | 40 |
| AI Coach | Không có | 3 |

Hạn mức đếm theo 24 giờ gần nhất. Khi hết lượt, người học miễn phí được gợi ý nâng cấp. Mọi chức năng AI vẫn cần máy chủ đã cấu hình Gemini.

Theo mã nguồn, tài khoản quản trị viên, kiểm duyệt viên và giáo viên (`TEACHER`) được dùng hạn mức Premium và AI Coach mà không cần mua. Trang `/premium` của các tài khoản này ghi "Tài khoản của bạn đã gồm Premium".

---

## Gia sư

Đăng nhập bằng một tài khoản gia sư demo, ví dụ `demo.tutor.thuha@example.test`. Gia sư cũng là người học, nên phải làm bài kiểm tra đầu vào ở lần đăng nhập đầu.

### Trở thành gia sư

1. Người học mở `/tutors/apply`. Điền hồ sơ giảng dạy: tiêu đề, giới thiệu, kỹ năng dạy, band IELTS, chứng chỉ, số năm dạy, học phí, ảnh đại diện.
2. Xác minh danh tính bằng eKYC là bước **không bắt buộc**. Ở môi trường demo, bước này là trang **mô phỏng** có ghi nhãn rõ.
3. Gửi hồ sơ. Trạng thái là "Đang chờ duyệt" cho tới khi quản trị viên duyệt. Tài khoản `demo.ungvien@example.test` đang ở trạng thái này.
4. Sau khi được duyệt, gia sư hiện trong danh sách `/tutors` và nhận thông báo.

### Trang gia sư (`/tutors/dashboard`)

- **Thu nhập:** số dư có thể rút và số tiền đang giữ, tách riêng tiền thật và tiền thử nghiệm. Tiền của mỗi buổi được giữ 24 giờ sau khi buổi học kết thúc.
- **Buổi dạy sắp tới** và **buổi đã dạy**, kèm trạng thái đánh giá và khiếu nại.
- **Giờ dạy hằng tuần:** bật hoặc tắt từng khung giờ rồi lưu.
- **Ngày nghỉ:** chặn các ngày không dạy.
- **Link phòng học mặc định**, và link riêng cho từng buổi.

![Trang gia sư](../evidence/screenshots/qa08-j-tutor-dashboard.png)

---

## Kiểm duyệt viên

Kiểm duyệt viên xử lý các nội dung bị người dùng báo cáo trong Community.

**Cấp vai trò** (seed không có sẵn kiểm duyệt viên):

1. Đăng nhập `demo.admin@example.test`, mở `/admin/users`.
2. Chọn một tài khoản, đổi vai trò thành `MODERATOR` và ghi lý do. Thao tác được ghi vào nhật ký.
3. Nên dùng một tài khoản tự đăng ký để không ảnh hưởng tới tài khoản demo khác.

Chỉ quản trị viên mới đổi được vai trò. Người dùng không tự cấp được.

**Sử dụng:**

1. Đăng nhập tài khoản kiểm duyệt viên, mở `/admin/moderation`. Kiểm duyệt viên chỉ thấy mục **Kiểm duyệt**; các trang quản trị khác báo không có quyền.
2. Hàng chờ hiện từng báo cáo: lý do, tác giả, nội dung, ghi chú của người báo cáo.
3. Chọn một hành động. Mọi hành động đều phải ghi lý do và được lưu vào nhật ký.

| Hành động | Ý nghĩa |
|---|---|
| **Ẩn nội dung** | Bài hoặc bình luận biến khỏi bảng tin. Tác giả vẫn thấy, kèm nhãn "Đã bị ẩn bởi kiểm duyệt" |
| **Khôi phục** | Hiện lại nội dung đã ẩn |
| **Bỏ qua báo cáo** | Báo cáo không vi phạm |
| **Chuyển lên quản trị viên** | Dùng cho báo cáo về người dùng cần quản trị viên quyết định |

Giới hạn của kiểm duyệt viên:

- Không được tạm khoá tài khoản (chỉ quản trị viên làm được).
- Không xử lý báo cáo về chính mình hoặc về nhân sự quản trị khác.

![Hàng chờ kiểm duyệt](../evidence/screenshots/qa08-h-admin-moderation.png)

---

## Quản trị viên

Đăng nhập `demo.admin@example.test` rồi mở `/admin`. Thanh điều hướng có:

| Mục | Đường dẫn | Chức năng |
|---|---|---|
| Tổng quan | `/admin` | Số liệu và biểu đồ hoạt động của hệ thống |
| Người dùng | `/admin/users` | Tìm theo email, vai trò, trạng thái. Đổi vai trò, tạm khoá, mở khoá, khoá vĩnh viễn, đánh dấu đã liên hệ. Mỗi thao tác cần lý do |
| Nội dung | `/admin/content` | Ẩn hoặc hiện bài học của từng kỹ năng, từng bài hoặc nhiều bài một lúc |
| Hồ sơ gia sư | `/admin/tutors` | Duyệt, yêu cầu bổ sung hoặc từ chối hồ sơ. Phải đánh dấu đủ các mục kiểm tra trước |
| Thanh toán | `/admin/payments` | Đơn hàng gần đây, tách tiền thật (payOS) và tiền thử nghiệm |
| Khiếu nại buổi học | `/admin/disputes` | Xử lý báo cáo sự cố buổi học, ví dụ hoàn tiền cho người học. Phải ghi kết luận |
| Khiếu nại tài khoản | `/admin/appeals` | Xét đơn kháng nghị của tài khoản bị tạm khoá |
| Kiểm duyệt | `/admin/moderation` | Như kiểm duyệt viên, thêm quyền tạm khoá tài khoản bị báo cáo |
| Nhật ký | `/admin/audit` | Lịch sử mọi thao tác quản trị và kiểm duyệt |

**Luồng gợi ý để thử nhanh với dữ liệu demo:**

1. `/admin/tutors`: duyệt hồ sơ của Ngọc Lan (`demo.ungvien`). Sau đó gia sư này xuất hiện ở `/tutors`.
2. `/admin/disputes`: giải quyết khiếu nại đang mở bằng "Hoàn tiền cho học viên". Người học nhận thông báo.
3. `/admin/payments`: xem các đơn thử nghiệm đã seed.
4. `/admin/audit`: xem lại các thao tác vừa làm.

![Duyệt hồ sơ gia sư](../evidence/screenshots/qa08-j-admin-tutors-queue.png)

---

## Ứng dụng Mobile

App Mobile (Expo) dùng chung tài khoản và dữ liệu với web, gồm:

- Đăng nhập và đăng ký.
- Bài kiểm tra đầu vào, bốn kỹ năng, từ vựng.
- Tiến độ, kế hoạch tuần, AI Coach.
- Arena, gia sư và buổi học.
- AI Tutor, Premium.

Các chức năng quản trị chỉ có trên web. Cách chạy xem [`apps/mobile/README.md`](../../apps/mobile/README.md) và mục 5 của [Hướng dẫn cài đặt](README.md).

## Đưa dữ liệu demo về ban đầu

Chạy lại `npm run demo:setup` (mục 7 của [Hướng dẫn cài đặt](README.md)). Lệnh này **xoá mọi dữ liệu** trong database demo, gồm tài khoản tự đăng ký, vai trò đã đổi và kết quả kiểm tra đầu vào, rồi tạo lại bộ dữ liệu ban đầu.
