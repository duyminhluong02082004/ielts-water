<p align="center">
  <img src="apps/web/src/app/icon.png" alt="IELTS Water" width="96" />
</p>

<h1 align="center">IELTS Water</h1>

<p align="center">
  Hệ thống hỗ trợ luyện thi IELTS thông minh, tích hợp công nghệ đánh giá và phản hồi tự động.<br />
  Khóa luận tốt nghiệp — Nhóm 104.
</p>

---

## Giới thiệu

IELTS Water giúp người học luyện đủ bốn kỹ năng IELTS. Hệ thống không chỉ cho biết câu trả lời đúng hay sai mà còn giải thích **vì sao**: chỉ ra bằng chứng trong bài đọc, giải thích bằng AI, chấm bài viết và bài nói theo tiêu chí IELTS.

Hệ thống gồm ba ứng dụng dùng chung một backend:

- **Web** (`apps/web`): ứng dụng chính cho người học, gia sư, kiểm duyệt viên và quản trị viên.
- **API** (`apps/api`): backend REST `/api/v1`, lưu dữ liệu tài khoản trong PostgreSQL.
- **Mobile** (`apps/mobile`): ứng dụng Expo cho người học, dùng chung tài khoản và dữ liệu với web.

## Chức năng chính

| Nhóm | Nội dung |
|---|---|
| **Reading** | Chế độ Exam (tính giờ), Practice (có hỗ trợ) và Study Mode. Chấm điểm, xem lại từng câu kèm bằng chứng trong bài, giải thích bằng AI, Paraphrase Map, tra nghĩa nhanh. |
| **Listening** | 10 đề luyện theo phần hoặc theo đề đầy đủ, mock test, transcript, giải thích bằng AI. Đề không có file audio được phát bằng giọng đọc có sẵn của trình duyệt. |
| **Writing** | 40 đề Task 1 và Task 2, trình soạn bài, lịch sử nộp bài, chấm và nhận xét bằng AI theo bốn tiêu chí IELTS. |
| **Speaking** | 52 chủ đề Part 1, 2, 3 và 10 mock test, ghi âm, chấm phát âm (Azure Speech), nhận xét bằng AI, giám khảo AI. |
| **AI Tutor, AI Feedback** | Trợ lý chat theo ngữ cảnh trang đang học. Trước khi nộp bài, AI chỉ gợi ý, không đưa đáp án. |
| **Từ vựng** | Lưu từ từ bài đọc và câu hỏi, sắp xếp theo thư mục và bộ sưu tập, ôn tập theo lặp lại ngắt quãng (Spaced Repetition). |
| **Placement Test, Study Plan** | Bài kiểm tra đầu vào bắt buộc (Reading và Listening), band mục tiêu, kế hoạch học theo tuần, theo dõi tiến bộ band. |
| **Theo dõi tiến độ** | Tổng quan, chuỗi ngày học, thống kê theo dạng câu hỏi, phân tích điểm yếu, thông báo, thành tích. |
| **Arena** | Đấu từ vựng 1v1 theo thời gian thực, xếp hạng Elo, bảng xếp hạng, xem lại trận. |
| **Community** | Bảng tin, bài viết, bình luận, bình chọn, thẻ, báo cáo vi phạm. Tự động chặn việc đăng thông tin liên lạc. |
| **Gia sư, đặt lịch** | Đăng ký làm gia sư, duyệt hồ sơ, lịch rảnh, đặt lịch, thanh toán qua payOS, đánh giá, báo cáo sự cố, hoàn tiền. |
| **Premium** | Gói 30 ngày thanh toán qua payOS. Nâng hạn mức AI mỗi ngày và mở khóa AI Coach. |
| **Kiểm duyệt, quản trị** | Hàng chờ báo cáo, ẩn hoặc khôi phục nội dung, quản lý người dùng và vai trò, tạm khóa và kháng nghị, quản lý nội dung, duyệt gia sư, thanh toán, khiếu nại, nhật ký kiểm toán. |
| **Web và Mobile** | Web có đầy đủ chức năng. Mobile tập trung vào người học: bốn kỹ năng, từ vựng, tiến độ, Arena, gia sư, AI Tutor, Premium. |

Một số chức năng cần dịch vụ bên ngoài (xem [Lưu ý](#lưu-ý)). Khi chưa cấu hình, hệ thống báo "chưa khả dụng", không tạo kết quả giả.

## Công nghệ

| Thành phần | Công nghệ |
|---|---|
| Web | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 |
| API | NestJS, Prisma 7, PostgreSQL 16, Zod, Socket.IO (Arena) |
| Mobile | Expo SDK 57, React Native, expo-router |
| Lưu trữ file | S3-compatible storage (MinIO khi chạy local) |
| Dịch vụ ngoài (tùy chọn) | Google Gemini (AI), Azure AI Speech (phát âm, giọng giám khảo), DeepL (tra nghĩa nhanh), payOS (thanh toán), SMTP (email) |
| CI | GitHub Actions. Web: typecheck, lint, build. API: Prisma generate, typecheck, lint, build, e2e |

## Cấu trúc dự án

```
package.json            npm workspace gốc (apps/web, apps/api)
apps/
  web/                  Next.js: routes trong src/app, giao diện trong src/components, logic trong src/lib
  api/                  NestJS: mỗi thư mục trong src/ là một module (auth, reading, listening,
                        writing, speaking, vocabulary, placement, study-plan, arena, community,
                        tutors, bookings, payments, premium, admin, ai, ...)
                        prisma/: schema và migration · src/scripts/: seed và demo
  mobile/               Ứng dụng Expo, cài đặt riêng (không thuộc npm workspace)
docs/
  demo/                 Hướng dẫn cài đặt, chạy demo, hướng dẫn sử dụng
  architecture/         Các quyết định kiến trúc
  product/              Đặc tả sản phẩm
  evidence/             Kết quả kiểm thử chức năng và ảnh chụp màn hình
  backlog/              Danh sách công việc
.github/workflows/      CI
```

## Bắt đầu sử dụng

| Tài liệu | Nội dung |
|---|---|
| [Hướng dẫn cài đặt và khởi chạy](docs/demo/README.md) | Cài đặt từ đầu, dựng dữ liệu demo, chạy Web, API, Mobile, tài khoản demo, lỗi thường gặp |
| [Hướng dẫn sử dụng](docs/demo/user-guide.md) | Các luồng chính theo vai trò: khách, người học, Premium, gia sư, kiểm duyệt viên, quản trị viên |
| [Hướng dẫn Mobile](apps/mobile/README.md) | Chạy ứng dụng di động bằng Expo |
| [Kết quả kiểm thử chức năng (QA-08)](docs/evidence/functional-evaluation-qa08.md) | 89 mục kiểm thử trên môi trường demo, kèm ảnh chụp màn hình |

Tóm tắt: cần Node 24, npm và Docker Desktop. Khi chạy local, web ở `http://localhost:3000`, API ở `http://localhost:3001`.

## Lưu ý

- **Dịch vụ ngoài là tùy chọn:**
  - AI (giải thích, chấm Writing và Speaking, AI Tutor, AI Coach) cần khóa Google Gemini.
  - Chấm phát âm và giọng giám khảo AI cần Azure AI Speech.
  - Tra nghĩa nhanh cần DeepL.
  - Thanh toán (đặt lịch có phí, Premium) cần tài khoản payOS và một địa chỉ HTTPS công khai để nhận webhook.
- **Email khi chạy demo local** được in ra console của API, không gửi thư thật.
- **Đây là đồ án học thuật.** Hệ thống chưa được kiểm chứng là sẵn sàng cho production. Hệ thống có thể self-host để trình diễn. Địa chỉ trình diễn (nếu có) do nhóm cung cấp riêng và không hoạt động liên tục 24/7.
- Repository **không chứa** mật khẩu, API key hay thông tin xác thực thật. Mật khẩu các tài khoản demo do người cài đặt tự đặt qua biến `DEMO_PASSWORD`.

## Dành cho người phát triển

- [`AGENTS.md`](AGENTS.md): quy ước làm việc và tầm nhìn sản phẩm.
- [`apps/web/README.md`](apps/web/README.md), [`apps/api/README.md`](apps/api/README.md): lệnh và cấu trúc riêng của từng ứng dụng.
- [`docs/backlog/master-backlog.md`](docs/backlog/master-backlog.md): danh sách công việc, mỗi việc có một mã (`RD-*`, `VOC-*`, `BE-*`, ...).
- Mỗi việc một branch, một PR. `main` được bảo vệ, không push trực tiếp.
