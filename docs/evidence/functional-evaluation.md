# Đánh giá chức năng trên môi trường demo (QA-07)

- **Ngày chạy:** 06/11/2026
- **Môi trường:** máy Windows 8 GB RAM; Postgres `ielts_water_demo` và MinIO (Docker); API `npm run demo:start` (email ra console, thanh toán và xác minh danh tính ở chế độ mô phỏng, AI = Gemini); web bản build `next build` + `next start` ở cổng 3000.
- **Cách kiểm thử:** trình duyệt Chromium headless (Playwright), đăng nhập bằng form thật với các tài khoản demo `@example.test`. Màn hình 1280x800; 390x844 cho các mục ghi rõ. Mỗi trang đều ghi nhận lỗi console và request thất bại.
- **Quy ước:** Pass = đã thấy kết quả đúng trong trình duyệt. Fail = lỗi đã thấy; nếu đã sửa trong đợt này thì ghi rõ cách sửa và đã chạy lại. Chưa kiểm thử = chưa chạy hoặc không chạy được, kèm lý do.
- Ảnh chụp màn hình nằm ở `docs/evidence/screenshots/` (tên ảnh ghi ở cột cuối).

Lưu ý về tốc độ: máy chỉ còn khoảng 200 MB RAM trống trong lúc chạy nên trình duyệt headless tải trang chậm (3–15 giây). Gọi trực tiếp API chỉ mất dưới 0,2 giây, nên đây là giới hạn của máy kiểm thử, không phải lỗi ứng dụng.

## A. Công khai

| # | Việc đã làm | Kỳ vọng | Thực tế | Kết quả | Ảnh |
|---|---|---|---|---|---|
| A1 | Mở trang chủ 1280 và 390 | Hiển thị, không tràn ngang, không lỗi | Hiển thị đúng; 390 không tràn ngang | Pass | a-home-390 |
| A2 | Mở danh sách Reading, Listening, Writing, Speaking (chưa đăng nhập) | Có danh sách, không lỗi | Cả bốn trang hiển thị đúng | Pass | |
| A3 | Danh sách tutor | 3 tutor demo kèm ảnh đại diện, giá, đánh giá | Hiển thị đúng | Pass | a-tutors-directory |
| A4 | Bảng xếp hạng Elo | Trang tải được | Tải được (lúc đầu trống vì chưa có trận) | Pass | a-leaderboard |
| A5 | Trang đăng nhập | Form hiển thị | Hiển thị đúng | Pass | a-login |
| A6 | Đăng ký tài khoản mới `qa07.new@example.test` | Tạo được và đăng nhập ngay (email xác minh là tuỳ chọn) | Tạo được, header hiện tài khoản mới; mã xác minh in ra log API | Pass | |
| A7 | Quên mật khẩu: nhập email, lấy mã 6 số trong log API, đặt mật khẩu mới | Đặt lại được, chuyển về trang đăng nhập có thông báo | Mã in ra console; đặt lại thành công, chuyển về `/login?reset=1` có dòng "Mật khẩu đã được đặt lại" | Pass | |

## B. Reading

| # | Việc đã làm | Kỳ vọng | Thực tế | Kết quả | Ảnh |
|---|---|---|---|---|---|
| B1 | Trang bắt đầu bài `full-reading-test-demo`, chọn phạm vi toàn bài | Phạm vi, chế độ, thời gian hiển thị | Hiển thị đúng (3 bài đọc, 40 câu) | Pass | |
| B2 | Exam (chế độ Thi, 60 phút), làm cả 3 passage, bỏ trống vài câu | Đồng hồ chạy, đếm số câu đã làm theo passage | Đúng (13/13, 6/13, 11/14) | Pass | b-reading-exam-timed |
| B3 | Nộp bài | Hỏi xác nhận, chuyển sang xem lại, hiện điểm | Hỏi xác nhận; hiện 10/40, band ước tính 2.5, tổng kết theo dạng câu | Pass | b-reading-result-score |
| B4 | Practice mode `?mode=practice` | Trang mở được | Mở được, không lỗi | Pass | |
| B5 | Xem lại bài làm, yêu cầu giải thích bằng AI cho câu 2 | Có kết quả giải thích | Có kết quả đầy đủ (bằng chứng, vì sao lựa chọn khác sai, cách tránh lỗi). Gemini mất khoảng 128 giây (xem mục Thời gian AI) | Pass (chậm) | b-reading-ai-explanation |
| B6 | Study Mode `/study` | Render được, nhãn "Paragraph 1", không hiện mã thô | Đúng, không thấy `p1`, `para-1`... | Pass | b-study-1280 |
| B7 | Teacher Preview chỉ hiện với `?teacher=1` hoặc `?debug=readiness` | Không hiện khi không có tham số | Không hiện khi thường; hiện với cả hai tham số | Pass | b-study-teacher-1280 |
| B8 | Lưu một từ vào Từ vựng của tôi (1280) | Nút chuyển "Đã lưu", đếm tăng | "Đã lưu", Từ vựng của tôi (1) | Pass | |
| B9 | Study Mode ở 390: mở bảng Từ vựng, lưu một từ | Danh sách từ cuộn được, bấm Lưu được | **Fail:** ô tìm kiếm cao khoảng 200 px (flex-basis bị áp theo chiều dọc) và các phần phía trên chiếm hết thẻ modal, danh sách từ nằm ngoài vùng nhìn thấy nên không bấm Lưu được. **Đã sửa** trong `readingStudy.module.css` (media query 640 px: ô tìm kiếm `flex: 0 0 auto`, cả thẻ modal cuộn, tab xuống dòng). Chạy lại ở 390: ô tìm kiếm cao 39 px, bấm Lưu thành công | Fail, đã sửa | b-study-vocab-390, b-study-vocab-saved-390 |
| B10 | Ôn tập Từ vựng: thẻ IPA | Dạng `/phiên âm/` | **Fail:** IPA hiện `//…//` (dữ liệu đã có dấu `/`, giao diện thêm lần nữa). **Đã sửa** bằng hàm `stripIpaSlashes` ở hai chỗ hiển thị; chạy lại thấy `/kritikli in-deyn-juhd/` | Fail, đã sửa | |

Chưa kiểm thử ở Reading: khôi phục lại bài đang làm dở sau khi đóng tab; các liên kết Practice/Timed giữ scope khi có scope tuỳ chỉnh (chỉ mở thử chế độ toàn bài).

## C. Listening

| # | Việc đã làm | Kỳ vọng | Thực tế | Kết quả | Ảnh |
|---|---|---|---|---|---|
| C1 | Làm Part 1 `graduate-job-fair-enquiry`, nộp | Chuyển sang trang xem lại có điểm | 0/10 (cố ý trả lời sai), có đáp án đúng, giải thích, nút "Giải thích bằng AI" | Pass | c-listening-exam, c-listening-result |
| C2 | Mock test 4 phần, điền thử rồi nộp | Điểm theo từng phần, ước tính band | 0/40, band 2 ước tính, chia 4 phần | Pass | c-listening-mock-result |
| C3 | Xem lại kết quả khi chưa đăng nhập | Lời nhắn đăng nhập | **Fail (đọc từ mã):** trang chỉ hiện "Đang tải…" mãi vì nhánh "đã đăng xuất" nằm sau nhánh đang tải. **Đã sửa** bằng cách đưa nhánh đăng xuất lên trước; chạy lại thấy "Bạn cần đăng nhập để xem kết quả đã lưu" | Fail, đã sửa | |

Chưa kiểm thử: nghe audio thật (âm thanh dùng giọng đọc của trình duyệt, headless không có loa); yêu cầu giải thích AI cho Listening.

## D. Writing

| # | Việc đã làm | Kỳ vọng | Thực tế | Kết quả | Ảnh |
|---|---|---|---|---|---|
| D1 | Mở đề Task 1 (bảng số liệu), chọn "Không tính giờ", viết bài 148 từ | Đếm từ, tự lưu | Soạn được | Pass | d-writing-editor |
| D2 | Nộp bài | Chuyển sang trang bài đã nộp | Có số từ, thời gian, phát hiện từ nối/lặp | Pass | d-writing-submitted |
| D3 | Chấm bằng AI | Band và nhận xét 4 tiêu chí | Gemini trả lời sau khoảng 42 giây, band 6.5 và nhận xét bằng tiếng Việt; thông báo "Bài Writing đã chấm xong" xuất hiện | Pass | d-writing-ai-assessment |
| D4 | Lịch sử, tiến độ, danh sách lần đã nộp | Trang tải được | Đều tải được, không lỗi | Pass | |

## E. Speaking

| # | Việc đã làm | Kỳ vọng | Thực tế | Kết quả | Ảnh |
|---|---|---|---|---|---|
| E1 | Danh sách, trang Part 1, Part 2, danh sách mock test, lịch sử, tiến độ, trang phiên cũ, trang giám khảo AI | Tải được | Đều tải được, không lỗi | Pass | e-speaking-part1 |
| E2 | Ghi âm Part 1 | Ghi, nghe thử, lưu | Không dùng được cờ `--use-fake-device-for-media-stream` (công cụ không cho truyền cờ). Thay bằng mic tổng hợp (AudioContext) ghi đè `getUserMedia` bằng script. Ghi được 6 giây, nghe thử được, lưu thành công | Pass (mic giả bằng script) | e-speaking-saved |
| E3 | Chấm phát âm sau khi lưu | Báo rõ khi không nhận ra lời nói | "Không nhận diện được lời nói trong bản ghi này…" (tín hiệu là âm thuần nên đúng như dự kiến) | Pass | |
| E4 | Chạy trọn một mock test Speaking, giám khảo AI nói chuyện | Hoàn thành | Chưa chạy: chỉ mở trang giới thiệu | Chưa kiểm thử | |

Khi chưa cấp quyền micro (lần thử đầu), giao diện báo "Micro bị chặn" bằng tiếng Việt kèm nút Thử lại (Pass).

## F. Từ vựng

| # | Việc đã làm | Kỳ vọng | Thực tế | Kết quả | Ảnh |
|---|---|---|---|---|---|
| F1 | Trang Từ vựng | Danh sách, bộ lọc, gợi ý từ lỗi sai | 20 từ; mục "từ trong câu bạn làm sai" nhận từ lời giải thích AI | Pass | f-vocabulary |
| F2 | Ôn tập theo lịch: hiện nghĩa, bấm "Nhớ" | Chuyển thẻ, giảm số thẻ | 11 thẻ → 10 | Pass | f-vocab-review-answer |
| F3 | Quiz nhanh | Câu hỏi trắc nghiệm | Hiện câu 1/20 và 4 lựa chọn. Nút đóng ghi "Close" bằng tiếng Anh: **đã sửa** thành "Đóng" (`VocabQuizModal.tsx`); mở lại ngày 09/11 thấy nút "Đóng" | Pass sau khi sửa | f-vocab-quiz |

## G. Tiến độ, thông báo, tài khoản

| # | Việc đã làm | Kỳ vọng | Thực tế | Kết quả | Ảnh |
|---|---|---|---|---|---|
| G1 | `/progress`, `/progress/insights` | Số liệu từ dữ liệu demo | Tiến độ 11% (13/118 đề), độ chính xác 52.1%; có hiển thị khung xám lúc đang tải | Pass | g-progress |
| G2 | Chuông thông báo | Danh sách thông báo, số chưa đọc | Có thông báo đăng nhập mới, Writing đã chấm, giải thích AI, từ vựng đến hạn, đặt lịch | Pass | g-notifications |
| G3 | `/profile`, `/settings`, `/account` | Mở được (`/account` chuyển về `/settings`) | Đúng | Pass | |
| G4 | Tải ảnh đại diện | Ảnh mới hiển thị | Ảnh được tải lên, ghi vào MinIO và hiển thị 256x256 | Pass | g-profile-avatar |

## H. Cộng đồng

| # | Việc đã làm | Kỳ vọng | Thực tế | Kết quả | Ảnh |
|---|---|---|---|---|---|
| H1 | Bảng tin 1280 và 390 | Danh sách bài viết | Đúng, không tràn ngang | Pass | h-community-feed, h-community-feed-390 |
| H2 | Đăng bài (tiêu đề, nội dung, thẻ #Reading) | Bài xuất hiện ở đầu | Xuất hiện | Pass | |
| H3 | Bình luận | Hiện ngay | Hiện ngay (3 bình luận) | Pass | |
| H4 | Bình chọn bài viết | Số điểm đổi | 2 → 0 sau khi đổi từ lên sang xuống | Pass | |
| H5 | Lưu bài | Nút đổi "★ Đã lưu" | Đúng | Pass | |
| H6 | Báo cáo bài | Hộp thoại lý do, gửi được | Gửi được, hiện "Cảm ơn bạn…" | Pass | h-community-report-dialog |
| H7 | Thành tích 1280 và 390 | Huy chương, tiến trình | 6/18 huy chương; 390 gọn | Pass | h-achievements-390 |

## I. Arena

Dùng một trình duyệt, hai ngữ cảnh (hai học viên `demo.hocvien` và `demo.hocvien2` đăng nhập riêng).

| # | Việc đã làm | Kỳ vọng | Thực tế | Kết quả | Ảnh |
|---|---|---|---|---|---|
| I1 | Hai học viên bấm "Vào trận ngay" | Ghép cặp | Ghép cặp được | Pass | |
| I2 | Chơi trọn 10 câu (A chọn đáp án đầu, B chọn đáp án thứ ba) | Trận kết thúc, có kết quả | Kết thúc sau khoảng 4 phút; A thắng 3/10 so với 2/10 | Pass | i-arena-question, i-arena-result-A |
| I3 | Elo | A tăng, B giảm | A 1200 → 1220 (+20), B 1200 → 1180 (−20) | Pass | |
| I4 | Bảng xếp hạng, xem lại trận | Hai người xuất hiện; xem lại từng câu | Tải được; trang xem lại hiện điểm, Elo +20, từng câu | Pass | i-leaderboard-after-match, i-arena-match-review |

## J. Tutor

| # | Việc đã làm | Kỳ vọng | Thực tế | Kết quả | Ảnh |
|---|---|---|---|---|---|
| J1 | Hồ sơ tutor có đánh giá | Hiển thị | Đúng (5.0, 1 đánh giá) | Pass | |
| J2 | Đặt lịch ở 390: chọn ngày, giờ, ghi chú, "Giữ chỗ và thanh toán" | Chuyển sang cổng thanh toán mô phỏng | Chuyển sang `/payments/test` có nhãn mô phỏng rõ | Pass | j-payment-mock-390 |
| J3 | Thanh toán mô phỏng thành công | Chuyển sang `/bookings`, buổi học "Đã xác nhận" | Đúng | Pass | |
| J4 | `/bookings` ở 390 | Thẻ buổi học dễ đọc | **Fail:** chữ bị ép thành cột hẹp vì nút nằm cùng hàng. **Đã sửa** (`Tutors.module.css`, `.lessonMain { flex: 1 1 14rem }`); chạy lại ở 390 nút xuống dòng dưới nội dung | Fail, đã sửa | j-bookings-390 |
| J5 | Huỷ buổi học | Hoàn tiền đầy đủ | Hộp xác nhận ghi rõ hoàn 350.000đ; trạng thái "Đã huỷ · đã hoàn tiền" | Pass | |
| J6 | Đánh giá buổi học | Gửi được | "Cảm ơn bạn đã đánh giá!", đánh giá hiện trong danh sách | Pass | j-review-dialog |
| J7 | Báo cáo sự cố buổi học (học viên) | Gửi được | Không chạy: buổi học duy nhất trong khung 24 giờ đã có báo cáo sẵn từ dữ liệu demo. Phía admin xử lý được (J9) | Chưa kiểm thử (phía học viên) | |
| J8 | Trang tutor (Cô Thu Hà): số dư, buổi sắp tới/đã dạy | Hiển thị | Đúng | Pass | j-tutor-dashboard |
| J9 | Admin: `/admin/tutors`, `/admin/payments`, `/admin/disputes` giải quyết khiếu nại | Mở được; hoàn tiền được | Cả ba mở được. Giải quyết khiếu nại "Hoàn tiền cho học viên" thành công, học viên thấy "Đã hoàn tiền" ở `/bookings` | Pass | j-admin-payments, j-admin-dispute-resolved |
| J10 | Đăng ký làm tutor bằng tài khoản mới: ảnh, hồ sơ, giấy tờ IELTS, xác minh mô phỏng, gửi duyệt | Gửi được, trạng thái "Đang chờ duyệt" | Đúng | Pass | j-tutor-apply-submitted |
| J11 | Admin duyệt hồ sơ đang chờ (chạy lại ngày 09/11 với Ngọc Lan (demo), vì hồ sơ QA đã bị xoá khi reset) rồi mở `/tutors` | Tutor xuất hiện công khai | Duyệt xong, hồ sơ rời hàng chờ và "Ngọc Lan" xuất hiện ở `/tutors`. Hồ sơ này không có giấy tờ nên không có nút mở tệp | Pass | j-tutors-after-approve |
| J12 | Hàng chờ duyệt tutor: huy hiệu "Đã kiểm duyệt" | Không hiện cho hồ sơ chưa duyệt | **Fail:** huy hiệu hiện cho cả hồ sơ đang chờ. **Đã sửa:** `TutorBadges` có tham số `approved` (mặc định true nên danh sách và hồ sơ công khai không đổi), hàng chờ truyền `status === "APPROVED"`. Chạy lại: hàng chờ không còn huy hiệu | Fail, đã sửa | j-admin-tutors-queue |
| J13 | `/admin/payments`: ô "Học viên đã trả" | Số dương, nhãn rõ | **Fail:** nhãn "(âm)" và số âm. **Đã sửa** chỉ ở phần hiển thị (dữ liệu sổ cái giữ nguyên dấu): nay phần Tiền thật hiện "0đ" (không còn "-0đ", dùng `Math.abs`) và phần thử nghiệm hiện "Học viên đã trả 1.700.000đ" (1.360.000đ tutor + 340.000đ phí). Ảnh đã chụp lại sau khi sửa | Fail, đã sửa | j-admin-payments |

## K. AI Tutor (chat)

| # | Việc đã làm | Kỳ vọng | Thực tế | Kết quả | Ảnh |
|---|---|---|---|---|---|
| K1 | Mở chat ở trang có ngữ cảnh (Study Mode), hỏi "Tóm tắt ý chính từng đoạn" | Trả lời dựa trên bài đang mở | Trả lời đúng theo bài demo, 19,2 giây | Pass | k-tutor-chat-with-context |
| K2 | Mở chat ở trang không có ngữ cảnh (Từ vựng), hai câu hỏi liên tiếp | Trả lời chung | 3,7 giây và 5,2 giây | Pass | k-tutor-chat-no-context |
| K3 | Lời chào của linh vật ở trang không có ngữ cảnh | Tiếng Việt | **Fail:** "Need help with IELTS?" bằng tiếng Anh. **Đã sửa** thành "Cần hỗ trợ về IELTS? Hỏi mình nhé" (`tutorContext.ts`); mở lại ngày 09/11 thấy lời chào tiếng Việt | Fail, đã sửa | k-tutor-greeting-vi |

## L. Trạng thái rỗng và lỗi

| # | Việc đã làm | Kỳ vọng | Thực tế | Kết quả | Ảnh |
|---|---|---|---|---|---|
| L1 | Mở các trang cần đăng nhập khi chưa đăng nhập | Lời nhắn đăng nhập hoặc chuyển về `/login` | `/profile`, `/account`, `/settings` chuyển về `/login`; `/bookings`, `/tutors/dashboard`, `/progress`, trang admin hiện lời nhắn đăng nhập/dành cho quản trị | Pass | l-loggedout-bookings |
| L2 | Mã bài không tồn tại (Reading, Listening, Writing, Speaking, tutor, bài cộng đồng...) | Trang 404 thân thiện bằng tiếng Việt | **Fail:** Next hiện trang 404 mặc định bằng tiếng Anh ("This page could not be found") không có menu. **Đã thêm** `app/not-found.tsx` (tiếng Việt, có header/footer, nút về trang chủ/danh sách) và `app/error.tsx` (báo lỗi tiếng Việt, nút Thử lại). Chạy lại: 15 địa chỉ sai cho kết quả hợp lý (404 tiếng Việt hoặc thông báo "Chưa tải được…") | Fail, đã sửa | l-404-unknown-lesson |
| L3 | Tắt API rồi mở 16 trang | Web không sập, báo lỗi dễ hiểu | Không trang nào sập. Danh sách báo "Không thể tải danh sách…/Chưa tải được…" bằng tiếng Việt. Khi `/auth/me` lỗi, header hiện như đã đăng xuất (đã được ghi chú trong mã) | Pass (xem ghi chú) | |

## Thời gian trả lời của AI (Gemini, lúc chạy)

| Chức năng | Thời gian |
|---|---|
| Giải thích Reading bằng AI (câu 2) | khoảng 128 giây (từ lúc yêu cầu đến lúc hoàn thành, theo thời điểm trong cơ sở dữ liệu) |
| Chấm Writing bằng AI (Task 1, 148 từ) | khoảng 42 giây |
| Chat AI Tutor có ngữ cảnh bài | 19,2 giây |
| Chat AI Tutor không có ngữ cảnh | 3,7 giây và 5,2 giây |

## Việc đã sửa (tóm tắt)

1. Study Mode ở 390: modal Từ vựng không cuộn tới danh sách, ô tìm kiếm quá cao (`readingStudy.module.css`).
2. Hiển thị IPA bị hai dấu `/` (`lib/vocabulary/ipa.ts`, `VocabularyCard.tsx`, `VocabularyReviewQueueModal.tsx`).
3. Nút đóng "Close" của Quiz từ vựng (`VocabQuizModal.tsx`).
4. Lời chào mặc định của AI Tutor bằng tiếng Anh (`tutorContext.ts`).
5. `/bookings` ở 390 bị ép cột chữ (`Tutors.module.css`).
6. Trang 404 và trang lỗi mặc định bằng tiếng Anh (`app/not-found.tsx`, `app/error.tsx`).
7. Xem lại kết quả Listening khi chưa đăng nhập kẹt ở "Đang tải…" (`ListeningAttemptReviewPage.tsx`).
8. `/admin/payments` không còn nhãn "(âm)" và số âm (chỉ đổi hiển thị) (`AdminPaymentsPage.tsx`).
9. Hàng chờ duyệt tutor không còn huy hiệu "Đã kiểm duyệt" cho hồ sơ chưa duyệt (`TutorParts.tsx`, `TutorReviewPage.tsx`).
10. Câu hướng dẫn Study Mode không còn nói "bên trái/bên phải" (`StudyModeGuideSteps.tsx`, `ReadingStudyPage.tsx`); kiểm tra lại ở 390.
11. `<html lang="vi">` (`app/layout.tsx`).

## Còn tồn tại, chưa sửa

- Giải thích Reading bằng AI mất hơn 2 phút ở lần chạy này (Gemini); giao diện có hiển thị "AI đang đọc lại bài…" và tự cập nhật, nhưng nên dặn người xem demo chuẩn bị trước.
- Dữ liệu từ vựng của bài Reading demo thiếu dấu tiếng Việt ("khong biet bay"). Là dữ liệu bài học, không phải mã.
- `npx eslint src` ở web báo 8 lỗi và 39 cảnh báo có sẵn từ trước (các quy tắc `react-hooks/set-state-in-effect`, `refs` trong các tệp reading-study, reading-exam); số lỗi giống hệt trước khi sửa.
