# Đánh giá chức năng trên môi trường demo (QA-08)

- **Ngày chạy:** 03/12/2026 (phần 1, mục A–F: sáng; phần 2, mục G–M: trưa)
- **Mã nguồn:** nhánh `qa-08/full-functional-pass`, trùng `main` tại `cad4887` (sau PAY-06).
- **Môi trường:** máy Windows 8 GB RAM; Postgres `ielts_water_demo` và MinIO (Docker `demo-postgres`, `demo-minio`), dựng lại bằng `npm run demo:setup` lúc 11:00 ngày 03/12; API `npm run demo:start`; web bản build `next build` + `next start` ở cổng 3000. Cấu hình do `demo:start` in ra:

  ```
  database : ielts_water_demo (localhost)
  email    : console (codes are printed in this log, nothing is sent)
  payments : payos (REAL money: payOS)
  identity : mock (simulated)
  storage  : s3 (http://localhost:19000, bucket ielts-water-audio)
  speech   : azure
  AI       : gemini
  ```

- **Cách kiểm thử:** Chromium headless (Playwright/patchright qua skill browser-automation), đăng nhập bằng form thật với tài khoản demo `@example.test` (mật khẩu ngẫu nhiên, chỉ lưu ngoài repo). Màn hình 1280x800; 390x844 cho các mục ghi rõ. Mỗi trang đều ghi nhận lỗi console và request thất bại (lỗi 401 `/auth/me` khi chưa đăng nhập là bình thường, không tính).
- **Quy ước:** giống QA-07. Pass = đã thấy kết quả đúng trong trình duyệt. Fail = lỗi đã thấy, ghi ở mục "Lỗi tìm thấy". Lúc chạy hai phần đầu không sửa mã; sau đó 12 lỗi được sửa trong cây làm việc của nhánh (chưa commit) và kiểm tra lại trên trình duyệt chiều 03/12 (mục "Kiểm tra lại sau khi sửa"): hàng đã sửa ghi "Fail, đã sửa" (hoặc giữ "Pass (có lỗi nhỏ)" kèm ghi chú đã sửa) như QA-07. Chưa kiểm thử = chưa chạy hoặc không chạy được, kèm lý do.
- Ảnh chụp màn hình nằm ở `docs/evidence/screenshots/` với tiền tố `qa08-` (tên ảnh ghi ở cột cuối, bỏ tiền tố).

## Tóm tắt

| Phần | Số mục | Pass | Fail, đã sửa | Fail còn lại | Chưa kiểm thử |
|---|---|---|---|---|---|
| Phần 1 (A–F) | 39 | 36 | 2 | 0 | 1 |
| Phần 2 (G–M) | 50 | 44 | 3 | 0 | 3 |
| **Tổng** | **89** | **80** | **5** | **0** | **4** |

"Pass (có lỗi nhỏ)" được tính là Pass. Tìm thấy 12 lỗi (QA8-001…012): 3 mức Trung bình (QA8-001 Study Mode mất phạm vi khi luyện tập, QA8-003 trang "Các lần đã nộp" Writing trống, QA8-010 AI Tutor lộ đáp án điền từ trước khi nộp), 9 mức Thấp. Không có lỗi làm sập trang hay sai tiền. Thanh toán payOS thật: chuyển hướng, trang QR đúng số tiền, trạng thái chờ, huỷ giữ chỗ (nhả giờ, link payOS bị huỷ) và thông báo khi quay về đều đúng, trên cả web và app; không có khoản thanh toán nào được thực hiện. Lúc chạy hai phần đầu không sửa mã; sau đó cả 12 lỗi đã được sửa (chưa commit) và kiểm tra lại trên trình duyệt: cả 12 đều đạt, kèm quy tắc mới của Arena (trận xếp hạng không ai trả lời thì không tính). Xem "Kiểm tra lại sau khi sửa".

Những gì thay đổi từ QA-07 và được kiểm thử thêm ở phần 1: Reading "choose N letters" chấm không phụ thuộc thứ tự (D1); danh sách hơn 25 mục không bị cắt (D2); khôi phục bài Reading làm dở sau khi đóng tab (chưa kiểm thử ở QA-07); speech chuyển từ `off` sang `azure` (chấm phát âm thật); AI-08 (fallback model) gián tiếp qua các lần gọi Gemini. Mobile Arena/tutor (MOB-11) và thanh toán payOS thuộc phần 2.

## A. Công khai

| # | Việc đã làm | Kỳ vọng | Thực tế | Kết quả | Ảnh |
|---|---|---|---|---|---|
| A1 | Mở trang chủ 1280 và 390 | Hiển thị, không tràn ngang, không lỗi | Hiển thị đúng; `scrollWidth` = `clientWidth` ở cả hai cỡ | Pass | a-home-390 |
| A2 | Mở danh sách Reading, Listening, Writing, Speaking (chưa đăng nhập) | Có danh sách, không lỗi | Cả bốn trang hiển thị, không lỗi console | Pass | |
| A3 | Danh sách tutor | 3 tutor demo kèm ảnh đại diện, giá, đánh giá | Cô Thu Hà 350.000đ/giờ ★5.0, Thầy Đức Minh 280.000đ ★5.0, Cô Hải Linh 220.000đ ★4.5, đủ 3 ảnh đại diện từ MinIO | Pass | a-tutors |
| A4 | Bảng xếp hạng Elo `/leaderboard` | Trang tải được | Tải được, "Chưa có ai chơi trận xếp hạng" (chưa có trận) | Pass | |
| A5 | Trang đăng nhập, trang đăng ký | Form hiển thị | Đúng, nhãn tiếng Việt | Pass | |
| A6 | Đăng ký `qa08.new@example.test` | Tạo được và đăng nhập ngay | Tạo được; mã xác minh 6 số in ra log API. Đăng ký lại cùng email báo "Email này đã có tài khoản. Bạn thử đăng nhập xem." | Pass | |
| A7 | Quên mật khẩu: nhập email, lấy mã trong log API, đặt mật khẩu mới, đăng nhập bằng mật khẩu mới | Đặt lại được | Trang báo mã hiệu lực 10 phút, nút gửi lại đếm ngược 60 giây; đặt lại xong chuyển về `/login?reset=1` có "Mật khẩu đã được đặt lại"; đăng nhập bằng mật khẩu mới thành công | Pass | |

## B. Reading

| # | Việc đã làm | Kỳ vọng | Thực tế | Kết quả | Ảnh |
|---|---|---|---|---|---|
| B1 | Trang bắt đầu `full-reading-test-demo`, phạm vi toàn bài | Phạm vi, chế độ, thời gian hiển thị | 3 bài đọc, 40 câu, đề xuất 60 phút, ba chế độ Học / Luyện tập / Chế độ Thi | Pass | |
| B2 | Chế độ Thi 60 phút, làm cả 3 passage, bỏ trống một số câu | Đồng hồ chạy, đếm số câu theo passage | Đúng: 13/13, 3/13, 9/14 | Pass | b-reading-exam |
| B3 | **Mới:** khôi phục bài làm dở sau khi đóng tab (mở tab mới cùng đường dẫn) | Hỏi tiếp tục, giữ đáp án và thời gian thật | Hộp "Bạn đang có một bài Reading làm dở" (lưu lần cuối, phạm vi), hai nút "Bắt đầu lại" / "Tiếp tục bài đang làm". Bấm Tiếp tục: giữ đủ 13/13, 3/13, 9/14; đồng hồ tính theo giờ thật (58:08 sau khoảng 2 phút từ lúc bắt đầu). Bản nháp ở `localStorage` | Pass | b-reading-resumed |
| B4 | Nộp bài | Hỏi xác nhận, chuyển sang xem lại, hiện điểm | Hộp xác nhận của trình duyệt; chuyển sang `/attempts/…`, 6/40, band ước tính 1.5, Đúng 6 / Sai 19 / Bỏ trống 15, tổng kết theo dạng câu | Pass | |
| B5 | Giải thích bằng AI một câu sai (Matching Headings) | Có kết quả giải thích | Xong sau khoảng 10 giây (QA-07: 128 giây): vì sao sai, vì sao đúng, bằng chứng kèm "Xem trong bài", loại lỗi, cách tránh, từ vựng | Pass | b-reading-ai |
| B6 | Trang bắt đầu, phạm vi tuỳ chỉnh (bỏ chọn Q6–13): Luyện tập / Học / Chế độ Thi | Liên kết giữ phạm vi | Luyện tập và Học đều mang `scope=mixed:…`; Chế độ Thi tự chuyển sang Luyện tập kèm lời giải thích ("Chế độ Thi chỉ dành cho bài đầy đủ"). Trang Luyện tập mở đúng "Mixed Practice · Q1–5 + Q14–20 + …" | Pass | |
| B7 | Study Mode `?scope=passage:2` (và `scope=mixed:…`), bấm "Sẵn sàng luyện tập" | Hộp Luyện tập giữ phạm vi đang học | **Fail:** hộp luôn chọn sẵn "Toàn bộ nội dung", liên kết là `/exam?mode=practice&minutes=60` (mất `scope`); với `passage:2` không có cả nút "Bài đọc 2" để chọn lại. Bấm Bắt đầu thì mở bài đầy đủ 40 câu. Xem QA8-001. **Đã sửa** (`ReadingStudyPage.tsx`: hộp Luyện tập nhận phạm vi đang học, chọn sẵn và thêm nút "Phạm vi đang học: …" bằng tiếng Việt). Chạy lại: `passage:2` chọn sẵn "Phạm vi đang học: Bài đọc 2 · Câu 14–26", liên kết `…/exam?mode=practice&scope=passage%3A2&minutes=60`, mở đúng "Passage 2 · Questions 14–26"; `mixed:…` chọn sẵn "Nhóm câu hỏi đã chọn · Câu 1–5, 14–20" và mở đúng "Mixed Practice · Q1–5 + Q14–20"; không có `scope` vẫn chọn "Toàn bộ nội dung" | Fail, đã sửa | b-study-practice-dialog-scope, fix-b-study-practice-scope, fix-b-study-practice-mixed |
| B8 | Study Mode `/study` | Nhãn "Paragraph 1", không hiện mã thô | Đúng (kiểm tra cả `full-reading-test-demo` và `kakapo-demo`, không thấy `p1`, `para-1`, `qid-…`) | Pass | b-study-1280 |
| B9 | Teacher Preview chỉ hiện với `?teacher=1` hoặc `?debug=readiness` | Không hiện khi thường | Không hiện khi thường và khi có `scope`; hiện "TEACHER PREVIEW · LESSON HEALTH" với cả hai tham số | Pass | b-study-teacher-1280 |
| B10 | Nhảy đoạn (`kakapo-demo`, nút "4") và Bản đồ bài đọc, 1280 và 390 | Đoạn 4 lên đầu vùng nhìn | 1280: Paragraph 4 ở y=176; 390: y=27. Tab Bản đồ hiện "Paragraph 1 · Species profile", ý chính, cách chuyển ý (song ngữ) | Pass | |
| B11 | Lưu từ vào Từ vựng của tôi ở 1280 và 390 (kiểm tra lại QA-07 B9) | Bấm Lưu được, đếm tăng | 1280: "Từ vựng của tôi (1)"; 390: modal cuộn được, ô tìm kiếm bình thường, lưu thêm được → (2), không tràn ngang | Pass | b-study-vocab-390 |
| B12 | **Mới (D1):** `kakapo-demo` Luyện tập, câu 17–19 "Which THREE…" (đáp án A, C, F), tick theo thứ tự ngược F → C → A, nộp | 3/3 | Bản nháp lưu `17:F, 18:C, 19:A`; kết quả 3/39, "Multiple Selection 3/3", cả ba câu "✓ Đúng" (17=A, 18=C, 19=F sau khi xếp lại). Bài đồng bộ lên `/progress/history` | Pass | |
| B13 | **Mới (D2):** danh sách hơn 25 mục | Hiện đủ | `/writing` 40 đề (15 Task 1 + 25 Task 2), `/speaking` 52 chủ đề, không có nút "Xem thêm" | Pass | |

Ghi chú: các ô chọn của câu 17–19 là checkbox không có nhãn truy cập (đọc màn hình chỉ nghe "checkbox"). Không tính là lỗi chức năng.

## C. Listening

| # | Việc đã làm | Kỳ vọng | Thực tế | Kết quả | Ảnh |
|---|---|---|---|---|---|
| C1 | Làm Part 1 `graduate-job-fair-enquiry`, nộp | Trang xem lại có điểm | 2/10, độ chính xác 20%, đáp án đúng và trích lời thoại cho từng câu | Pass | c-listening-result |
| C2 | Giải thích bằng AI (câu 2, Surname) | Có kết quả | Xong sau khoảng 30 giây: lý do, bằng chứng trong lời thoại kèm "▶ Nghe lại đoạn này", cách tránh, từ vựng. Phần "Loại lỗi" có một câu tiếng Anh ("Learner wrote a completely different name…"), xem QA8-002. **Đã sửa** (`listening-explanation.rules.ts` kiểm tra tiếng Việt cả `errorReason`). Chạy lại một lần (câu 3, First name): "Loại lỗi: Nghe nhầm thông tin. Học viên nghe nhầm hoặc điền nhầm tên không có trong bài nghe.", toàn bộ tiếng Việt, xong sau khoảng 10 giây | Pass (có lỗi nhỏ, đã sửa) | c-listening-ai, fix-c-listening-ai |
| C3 | Mock test 4 phần `university-course-enquiry`, điền thử rồi nộp | Điểm từng phần, band ước tính | 1/40, band 2, chia 4 phần | Pass | c-listening-mock-result |
| C4 | Mở trang xem lại khi chưa đăng nhập (kiểm tra lại QA-07 C3) | Lời nhắn đăng nhập | "Bạn cần đăng nhập để xem kết quả đã lưu của bài nghe này." kèm nút Đăng nhập | Pass | |

Ghi chú: Part và mock test đều nộp ngay khi bấm "Nộp bài", không hỏi xác nhận dù còn nhiều câu trống (Reading có hỏi). Ghi lại để cân nhắc, không tính là lỗi. Chưa kiểm thử: nghe audio thật (headless không có loa).

## D. Writing

| # | Việc đã làm | Kỳ vọng | Thực tế | Kết quả | Ảnh |
|---|---|---|---|---|---|
| D1 | Đề Task 1 (bảng số liệu), "Không tính giờ", viết bài 174 từ | Đếm từ, tự lưu | "Số từ 174/ tối thiểu 150", "Đã lưu" | Pass | d-writing-editor |
| D2 | Nộp bài | Trang bài đã nộp | Số từ, số đoạn, thời gian, từ nối, từ lặp, độ dài câu | Pass | |
| D3 | Chấm bằng AI | Band và nhận xét 4 tiêu chí | Xong sau khoảng 10 giây (QA-07: 42 giây), band 7.5, nhận xét tiếng Việt theo 4 tiêu chí | Pass | d-writing-ai |
| D4 | `/writing/history`, `/writing/progress` | Tải được, có bài vừa nộp | Cả hai có bài vừa nộp (lịch sử từ tài khoản) | Pass | |
| D5 | Trang "Các lần đã nộp" của đề vừa nộp `/writing/<đề>/submissions` | Có bài vừa nộp | **Fail:** "Bạn chưa nộp bài nào cho đề này" và "Đồng bộ giữa các thiết bị chưa có", trong khi bài đã lưu vào tài khoản và hiện ở `/writing/history`. Xem QA8-003. **Đã sửa** (`WritingSubmissionsPage.tsx` đọc thêm bài trên tài khoản khi đăng nhập). Chạy lại với hai đề có bài trên tài khoản (`wrt-t1-pie-chart-…`, `wrt-t2-advantage-disadvantage-language-apps`): "Gồm các bài đã lưu trên tài khoản của bạn và bài lưu trong máy này. Lần thứ 1 · 20:42 30/11/2026 · Số từ: 164…", liên kết tới đúng bài | Fail, đã sửa | fix-d-writing-submissions |

## E. Speaking

| # | Việc đã làm | Kỳ vọng | Thực tế | Kết quả | Ảnh |
|---|---|---|---|---|---|
| E1 | Danh sách, Part 1/2/3, danh sách mock test, trang mock test, trang giám khảo AI, lịch sử, tiến độ, trang phiên cũ | Tải được | Đều tải được (HTTP 200), không lỗi console | Pass | |
| E2 | Ghi âm Part 1 (`spk-p1-family`) | Ghi, nghe thử, lưu | Ghi 7 giây, có Phát bản ghi / Ghi lại / Lưu bản ghi; lưu thành công ("Đã lưu"). Micro trong headless: tín hiệu tổng hợp | Pass (micro giả) | e-speaking-saved |
| E3 | Chấm phát âm sau khi lưu (Azure, mới bật) | Có kết quả hoặc báo rõ | "Điểm phát âm: 9/100", một "từ" nhận được (tín hiệu là âm thuần nên đúng như dự kiến); chú thích rõ đây không phải band | Pass | |
| E4 | Hoàn thành phiên Part 1, chấm Speaking bằng AI | Trang xem lại, báo rõ khi thiếu lời nói | Trang phiên: 1/5 câu, 7 giây; "Chưa có đủ lời nói trong các bản ghi để chấm bằng AI." | Pass | |
| E5 | Mock test Speaking `spk-mock-01` đầy đủ (ghi câu 1, bỏ qua các câu còn lại, qua Part 2 và Part 3, "Hoàn thành bài thi") | Hoàn thành, có trang xem lại | Hoàn thành, chuyển sang trang phiên "FULL SPEAKING TEST · XEM LẠI", 1/16 câu. (QA-07 E4 chưa chạy được) | Pass | |
| E6 | Giám khảo AI `spk-mock-01` | Giám khảo nói, nghe, hỏi tiếp | Giám khảo đọc lời chào và câu hỏi đầu (giọng từ API, 4 file `…/speech` HTTP 200, có phụ đề); đến lượt người học, ghi âm chạy, "Tôi nói xong" lưu được câu 1 (1/16). Sang câu tiếp, trình duyệt headless báo micro bị chặn, bài dừng với lời nhắn tiếng Việt và nút "Tiếp tục bài thi (1/16 câu)" | Chưa kiểm thử (trọn bài; giới hạn quyền micro của headless) | e-examiner |

Ghi chú: khi chưa cấp quyền micro, mock test hiện "Micro bị chặn… Thử lại" và giám khảo AI hiện "Bạn đã chặn micro…" (Pass, xử lý tốt). Trang Tiến độ Speaking/Writing vẫn ghi "Speaking chưa có chấm điểm tự động" và "Bài viết cần người chấm mới đánh giá được" dù đã có chấm bằng AI, xem QA8-004. **Đã sửa:** chạy lại thấy cả hai trang ghi "Ở đây chỉ có số liệu về việc luyện tập; nhận xét và band ước tính từ AI cho từng bài nằm ở trang xem lại của bài đó."

## F. Từ vựng

| # | Việc đã làm | Kỳ vọng | Thực tế | Kết quả | Ảnh |
|---|---|---|---|---|---|
| F1 | Trang Từ vựng | Danh sách, bộ lọc, gợi ý từ lỗi sai | 16 từ (14 từ seed + 2 từ vừa lưu ở Study Mode); mục "Từ trong câu bạn làm sai" có 3 từ lấy từ giải thích AI của Reading và Listening vừa làm; "Lưu để ôn" hoạt động (3 → 2). Bộ lọc "Bài học" hiện mã thô `community-centre-enrolment`, `wrt-t2-advantage-disadvantage-language-apps`, xem QA8-005. **Đã sửa** (`VocabularyPage.tsx` dùng `lessonTitle` của từ đã lưu khi không có trong danh sách bài Reading). Chạy lại: ô chọn hiện "Community centre enrolment", "Learning languages with apps", "Urban Farming"…, không còn mã thô | Pass (có lỗi nhỏ, đã sửa) | f-vocabulary, fix-f-vocabulary |
| F2 | IPA (kiểm tra lại QA-07 B10) | Dạng `/phiên âm/` | Thẻ từ hiện `UK: /ˈkrɪt.ɪ.kli ɪnˈdeɪn.dʒəd/`, không còn `//…//` | Pass | |
| F3 | Ôn tập theo lịch: hiện nghĩa, bấm "Nhớ", ôn hết | Chuyển thẻ, giảm số thẻ | 7 → 6 → … → "Xong phiên ôn hôm nay", 7 lượt ôn, "Vừa xếp lịch: outweigh → 1 ngày". Thẻ "surname" (lưu từ lỗi sai Listening) ghi "Ngữ cảnh bài đọc: “phân biệt với first name (tên)”", xem QA8-006. **Đã sửa** (`getContextLabel` trong `vocabularyData.ts`, dùng ở thẻ từ và hộp ôn tập). Chạy lại: từ lưu từ lỗi sai ("full name", giải thích AI Listening) hiện "Ghi chú: Bao gồm cả tên (first name) và họ…" không có ngoặc kép; từ của bài Writing hiện "Ngữ cảnh bài viết", từ Reading vẫn "Ngữ cảnh bài đọc" | Pass (có lỗi nhỏ, đã sửa) | f-vocab-review, fix-f-vocab-review-note |
| F4 | Quiz nhanh (kiểm tra lại QA-07 F3) | Câu hỏi trắc nghiệm, nút "Đóng" | "Câu 1 / 17", 4 lựa chọn, nút "Đóng" tiếng Việt | Pass | f-vocab-quiz |

Không có thẻ nào đến hạn có IPA trong phiên ôn này, nên phần hiển thị IPA trong hộp ôn tập chỉ kiểm tra gián tiếp (cùng hàm `stripIpaSlashes` với thẻ từ).

## Kiểm tra lại các mục QA-07 (A–F)

| Mục QA-07 | Trạng thái QA-08 |
|---|---|
| B9 Study Mode 390, modal Từ vựng | Vẫn đúng (B11) |
| B10 IPA hai dấu `/` | Vẫn đúng (F2) |
| C3 Xem lại Listening khi chưa đăng nhập | Vẫn đúng (C4) |
| F3 Nút "Close" của Quiz | Vẫn "Đóng" (F4) |
| Việc đã sửa 10: Study Mode không nói "bên trái/bên phải" | Câu hướng dẫn hiện "Đọc bài trong khung bài đọc… khung công cụ học" (B8) |
| Còn tồn tại: giải thích Reading bằng AI mất hơn 2 phút | Đã cải thiện: khoảng 10 giây (B5); Listening khoảng 30 giây (C2) |
| Còn tồn tại: dữ liệu từ vựng Reading demo thiếu dấu ("khong biet bay") | Vẫn còn trong `apps/web/src/data/reading/full-reading-test-demo.ts` (dữ liệu bài học) |
| Còn tồn tại: 8 lỗi eslint có sẵn | Chưa kiểm thử (không chạy công cụ phát triển trong đợt QA trên máy 8 GB) |
| Chưa kiểm thử ở QA-07: khôi phục bài Reading làm dở; Practice/Timed giữ scope tuỳ chỉnh | Khôi phục: Pass (B3). Giữ scope: Pass ở trang bắt đầu (B6), Fail ở Study Mode (B7) |
| Chưa kiểm thử ở QA-07: giải thích AI cho Listening | Pass (C2) |
| Chưa kiểm thử ở QA-07: mock test Speaking trọn bài | Pass với bỏ qua câu (E5); giám khảo AI vẫn chưa chạy trọn (E6) |

## Thời gian trả lời của AI và dịch vụ giọng nói (lúc chạy, 03/12)

| Chức năng | Thời gian |
|---|---|
| Giải thích Reading bằng AI (Matching Headings) | khoảng 10 giây |
| Giải thích Listening bằng AI (câu 2) | khoảng 30 giây |
| Chấm Writing bằng AI (Task 1, 174 từ) | khoảng 10 giây |
| Chấm phát âm Azure (bản ghi 7 giây) | dưới 15 giây |

Không gặp lỗi hạn mức (quota) Gemini trong phần 1. Log API không có dòng ERROR/WARN.

## G–M (phần 2)

Phần 2 chạy trưa 03/12/2026 (11:35–12:25) trên cùng môi trường, nối tiếp dữ liệu của phần 1. Dữ liệu demo bị thay đổi ở phần 2:

- Cộng đồng: một bài "QA08: Cách luyện Matching Headings hiệu quả?" của `demo.hocvien` (kèm 1 bình luận, 1 lượt bình chọn, 1 lượt lưu của `demo.hocvien2`), đã bị admin ẩn qua kiểm duyệt.
- Arena: 4 trận xếp hạng. Elo hiện tại: `demo.hocvien` 1220, `demo.hocvien2` 1201, `demo.ungvien` 1179. Cặp `demo.hocvien`/`demo.hocvien2` đã dùng hết 3 trận tính Elo của ngày 03/12.
- Tutor: 3 lần giữ chỗ với Cô Hải Linh (CN 06/12 15:00) qua payOS thật, cả 3 đã huỷ (không thanh toán); buổi seed sắp tới với Cô Thu Hà (04/12 20:00) đã huỷ và hoàn tiền; đánh giá 4 sao cho buổi đã học với Thầy Đức Minh; khiếu nại đang mở đã giải quyết "Hoàn tiền cho học viên"; hồ sơ Ngọc Lan (`demo.ungvien`) đã được duyệt và hiện công khai; giờ dạy của Thầy Đức Minh bị lưu lại rồi khôi phục bằng API (xem QA8-008).
- Reading: thêm 1 lần nộp Luyện tập `urban-noise-demo` (1/13) để thử AI Tutor sau khi nộp. Thông báo của `demo.hocvien` đã được đánh dấu đã đọc khi mở chuông.

### G. Tiến độ, thông báo, tài khoản

| # | Việc đã làm | Kỳ vọng | Thực tế | Kết quả | Ảnh |
|---|---|---|---|---|---|
| G1 | `/progress`, `/progress/insights` (`demo.hocvien`) | Số liệu từ dữ liệu demo và bài vừa làm | 16/118 đề (13.6%), 5 giờ 50 phút, 273 câu, độ chính xác 46.5%; Reading 6/6, Writing 3 bài (gồm bài nộp ở phần 1). Trang phân tích gợi ý "Luyện thêm dạng Matching Information (đúng 0% trong 20 câu)", "6 lần chọn NOT GIVEN khi đáp án là TRUE" | Pass | g-progress |
| G2 | Chuông thông báo | Danh sách, số chưa đọc, có thông báo đặt lịch của buổi seed | "Thông báo, 6 chưa đọc"; có "Bài Writing đã chấm xong… Band ước tính 7.5", "Có 6 từ vựng đến hạn ôn", "Đã đặt lịch học thành công 20:00 Th 6, 04/12" (`booking.confirmed`), bình luận và trả lời cộng đồng. Mở chuông thì tất cả được đánh dấu đã đọc | Pass | g-notifications |
| G3 | `/profile`, `/settings`, `/account` | Mở được, `/account` chuyển về `/settings` | Đúng; hồ sơ có chuỗi 12 ngày, số bài theo kỹ năng | Pass | |
| G4 | Cài đặt: bật "Nhắc tôi khi có từ vựng đến hạn ôn", tải lại, tắt lại; xem Phiên đăng nhập | Lưu được, giữ sau khi tải lại | Hiện "Đã lưu", giữ nguyên sau khi tải lại; đã trả về trạng thái tắt. Danh sách phiên hiện "Thiết bị này" và nút "Đăng xuất 4 thiết bị khác"; có Tạm khoá và Xoá tài khoản (không bấm) | Pass | g-settings |

Không chạy lại: tải ảnh đại diện (QA-07 G4 Pass, mã không đổi).

### H. Cộng đồng

| # | Việc đã làm | Kỳ vọng | Thực tế | Kết quả | Ảnh |
|---|---|---|---|---|---|
| H1 | Bảng tin 1280 và 390 | Danh sách bài, không tràn ngang | Đúng; 390: `scrollWidth` = `clientWidth` = 390 | Pass | h-community-feed, h-community-feed-390 |
| H2 | Đăng bài loại "Câu hỏi" kèm thẻ #Reading | Bài xuất hiện đầu bảng tin | Xuất hiện ngay "Minh Anh (demo) · Vừa xong · Câu hỏi … #Reading" | Pass | |
| H3 | Lọc theo thẻ #Reading (`demo.hocvien2`) | Chỉ bài có thẻ | Chỉ còn bài vừa đăng và "Làm sao để không mất điểm ở dạng True/False/Not Given?" | Pass | |
| H4 | Bình luận, bình chọn "Hữu ích", lưu bài | Cập nhật ngay | Điểm 0 → 1; "1 BÌNH LUẬN" hiện ngay; nút đổi "★ Đã lưu"; tác giả nhận thông báo "Quốc Bảo (demo) đã bình luận bài của bạn" | Pass | |
| H5 | Báo cáo bài (Spam hoặc quảng cáo, kèm ghi chú) | Gửi được | "Cảm ơn bạn. Đội kiểm duyệt sẽ xem xét — người bị báo cáo không biết ai đã báo cáo." | Pass | h-community-report-dialog |
| H6 | **Mới:** `/admin/moderation` (admin): xem báo cáo, ẩn nội dung | Hàng chờ, bắt buộc lý do, ẩn được | Thẻ báo cáo có lý do, tác giả, nội dung, ghi chú người báo cáo. Nút "Ẩn nội dung" và "Bỏ qua báo cáo" bị khoá đến khi nhập "Lý do" (ghi vào nhật ký). Sau khi ẩn: tab "Đã xử lý" hiện "Đang ẩn"; người khác mở bài thấy "Bài viết không tồn tại, đã bị xoá hoặc bạn không có quyền xem." và bài biến khỏi bảng tin; tác giả vẫn thấy bài với nhãn "Đã bị ẩn bởi kiểm duyệt" | Pass | h-admin-moderation |
| H7 | `/admin/moderation` bằng tài khoản học viên | Bị chặn | "Trang này dành cho đội kiểm duyệt." | Pass | |
| H8 | Đăng bài có "zalo 0912 345 678" | Chặn thông tin liên hệ (như tutor) | Bài đăng được nguyên văn. Bộ lọc liên hệ (TUT-03) chỉ áp dụng cho hồ sơ tutor, ghi chú đặt lịch và đánh giá, không áp dụng cho cộng đồng. Phải nhờ người khác báo cáo rồi admin ẩn tay. Xem QA8-007. **Đã sửa** (`contact-guard.ts` thêm chế độ `community`, áp dụng cho bài và bình luận; web và app hiện lời nhắn). Chạy lại trên web: bài có "zalo 0912 345 678" bị từ chối "Vui lòng không đăng số điện thoại trong cộng đồng…"; bài có `https://zalo.me/g/…` bị từ chối "…đường link tới Zalo, Telegram, Facebook hay ứng dụng nhắn tin…"; bài có link `https://www.ielts.org/…` và "mình học qua Telegram group" đăng được; bình luận có "0987 654 321" bị từ chối, bình luận thường gửi được. App (390): bài có số Zalo bị từ chối với cùng lời nhắn, bài thường đăng được. Các bài thử đã xoá | Pass (có lỗi nhỏ, đã sửa) | fix-h-community-contact-refused, fix-h-community-normal-link-ok, fix-h-community-comment-refused, fix-m-community-contact-refused-390 |
| H9 | Thành tích 390 | Huy chương, tiến trình, không tràn | 7/18 huy chương, "Sắp đạt: Listening band 7 6.5/7"; không tràn ngang | Pass | |

### I. Arena

Một trình duyệt, hai ngữ cảnh đăng nhập riêng.

| # | Việc đã làm | Kỳ vọng | Thực tế | Kết quả | Ảnh |
|---|---|---|---|---|---|
| I1 | `demo.hocvien` và `demo.hocvien2` bấm "Vào trận ngay" | Ghép cặp, trận xếp hạng | Ghép trong vài giây, "Câu 1/10 · Vocabulary Duel · Xếp hạng", "Trận xếp hạng: kết quả thay đổi Elo." | Pass | i-arena-question |
| I2 | Chơi trọn 10 câu (A chọn đáp án đầu, B chọn đáp án thứ ba) | Kết thúc, có kết quả | A "Chiến thắng! 👑" 4/10 (436 điểm) so với 2/10 (218 điểm), "Thắng thua tính theo số câu đúng trước: 4 so với 2" | Pass | i-arena-result-A |
| I3 | Elo | A tăng, B giảm | A 1200 → 1220 (+20), B 1200 → 1180 (−20); `/arena/me` khớp | Pass | |
| I4 | Rời trận xếp hạng ngay câu 1 (`demo.ungvien` gặp `demo.hocvien2`) | Hỏi xác nhận, người rời thua, Elo đổi | Hộp "Rời trận bây giờ sẽ bị tính là thua. Bạn chắc chứ?"; người rời "Thua rồi · Bạn đã rời trận", Elo 1200 → 1179 (−21); đối thủ "Chiến thắng! Đối thủ đã rời trận", 1180 → 1201 (+21); `endReason: forfeit` | Pass | i-arena-forfeit-B |
| I5 | Bảng xếp hạng và xem lại trận | Ba người chơi; xem lại từng câu | 🥇 Minh Anh 1220, 🥈 Quốc Bảo 1201, 🥉 Ngọc Lan 1179 (dấu "?" = tạm tính dưới 10 trận). Trang xem lại: điểm, "Elo +20", từng câu với đáp án đã chọn, đáp án đúng và câu ví dụ | Pass | i-leaderboard-after-match, i-arena-match-review |

Ghi chú: hai lần chạy đầu của script không bấm được đáp án (lỗi script kiểm thử). Hai trận đó vẫn được tính là trận xếp hạng hoà 0–0 (Elo không đổi vì hai người bằng điểm) và dùng mất 2 trong 3 lượt tính Elo của cặp trong ngày. **Đã đổi quy tắc** (`arena.service.ts`): trận xếp hạng chạy hết giờ mà không ai trả lời câu nào thì không tính xếp hạng (`endReason: no_answers`), không đổi Elo, không dùng lượt trong ngày; rời trận vẫn là thua. Đã kiểm tra lại, xem "Kiểm tra lại sau khi sửa".

### J. Tutor và thanh toán payOS (tiền thật)

| # | Việc đã làm | Kỳ vọng | Thực tế | Kết quả | Ảnh |
|---|---|---|---|---|---|
| J1 | Danh sách tutor, hồ sơ Cô Hải Linh (rẻ nhất, 220.000đ) | Hồ sơ, lịch trống | ★ 4.5 (2), "Đã kiểm duyệt", "Xác minh thử nghiệm", 8 ngày có giờ trống trong 2 tuần | Pass | |
| J2 | Bộ lọc liên hệ: ghi chú đặt lịch có "zalo 0912 345 678" và "hocvien(at)gmail(dot)com"; đánh giá có "telegram" | Bị từ chối với lời giải thích | API trả 422, không tạo đơn. Lời nhắn tiếng Việt đúng loại: "Không ghi email ở đây: học và thanh toán qua IELTS Water để bạn được bảo vệ…", "Không ghi Zalo, Telegram hay ứng dụng nhắn tin khác ở đây…" | Pass | j-booking-contact-guard |
| J3 | Đặt CN 06/12 15:00, "Giữ chỗ và thanh toán" | Chuyển sang trang payOS thật, có QR, đúng số tiền | Chuyển tới `pay.payos.vn/web/…`: tên "IELTS WATER", ảnh VietQR 301x301, "Số tiền: 220,000 vnd", hạn thanh toán 15 phút. **Không thanh toán, không bấm gì trên payOS.** Ảnh chụp trang payOS chứa tên và số tài khoản người nhận nên không đưa vào repo | Pass | |
| J4 | Quay lại (Back), mở `/bookings` | Trạng thái chờ | "Cô Hải Linh (demo) · Chờ xác nhận thanh toán · 220.000đ · Giữ chỗ thêm khoảng 15 phút. Nếu bạn vừa thanh toán, đợi một chút…"; trang tự tải lại mỗi 5 giây | Pass | j-bookings-pending |
| J5 | Huỷ giữ chỗ | Nhả giờ, huỷ link payOS | Hỏi "Huỷ giữ chỗ này?" → "Đã huỷ."; đơn `CANCELLED`; giờ 06/12 15:00 trở lại trong `/tutors/:id/slots`. Mở lại link payOS: "Đơn hàng không tồn tại hoặc đã được xử lý" (link đã bị huỷ). Log API **không** có dòng nào về việc huỷ: mã chỉ ghi log khi huỷ thất bại (`payments.service.ts`, `log.warn`), nên chỉ kiểm chứng được qua trang payOS | Pass (xem ghi chú) | |
| J6 | Mở `/bookings?cancel=true&orderCode=<mã đơn>` | Thông báo quay về sau khi huỷ | "Thanh toán chưa hoàn tất. Chỗ đã được nhả – bạn có thể đặt lại khi muốn."; tham số bị xoá khỏi địa chỉ (tải lại không hiện lại) | Pass | j-bookings-cancel-return |
| J7 | Huỷ buổi seed đã xác nhận (Cô Thu Hà, 04/12 20:00, còn hơn 24 giờ) | Hoàn tiền ngay (đơn thử nghiệm) | Hỏi "Huỷ buổi học? Bạn sẽ được hoàn 350.000đ đầy đủ." → "Đã huỷ và hoàn tiền."; thẻ "Đã huỷ · đã hoàn tiền"; đơn `REFUNDED`. Cô Thu Hà nhận "Một buổi học đã bị huỷ · đã hoàn tiền" | Pass | j-bookings-refunded |
| J8 | Đánh giá buổi đã học (Thầy Đức Minh), 4 sao | Gửi được, hiện trên hồ sơ | "Cảm ơn bạn đã đánh giá!"; API đánh giá: rating 4; Thầy Đức Minh từ ★ 5.0 (1) thành ★ 4.5 (2); tutor nhận thông báo | Pass | j-review-dialog |
| J9 | Báo cáo sự cố (phía học viên) | Gửi được | Không chạy: buổi học duy nhất trong khung 24 giờ đã có khiếu nại seed (như QA-07) | Chưa kiểm thử | |
| J10 | Trang tutor (Thầy Đức Minh, Cô Thu Hà): số dư, buổi sắp tới/đã dạy | Hiển thị đúng | Tiền thật 0đ; phần thử nghiệm "224.000đ có thể rút · đang giữ 224.000đ"; buổi đã dạy kèm "🛟 Buổi học bị cắt ngắn · Đang xem xét". Sau khi admin hoàn tiền (J14): "đã hoàn tiền cho học viên", đang giữ 0đ | Pass | j-tutor-dashboard |
| J11 | Giờ dạy hằng tuần: bật T7 10:00, Lưu, tắt lại, Lưu | Lưu được, các giờ khác giữ nguyên | "Đã lưu 4 giờ dạy mỗi tuần." nhưng sau hai lần lưu, giờ T5 19:30 có sẵn trong dữ liệu đã **bị xoá** (lưới chỉ có ô tròn giờ; trước đó trang ghi "3 giờ mỗi tuần" trong khi tutor có 4 giờ). Đã khôi phục bằng API. Xem QA8-008. **Đã sửa** (`TutorDashboardPage.tsx`: giờ lẻ được giữ khi lưu và liệt kê ở "Giờ dạy khác", ô trùng bị khoá). Chạy lại (sau `demo:setup`): "Giờ dạy khác (không nằm tròn giờ trên lưới), vẫn được giữ khi lưu: T5 19:30–20:30 ✕", "4 khung giờ mỗi tuần"; ô T5 19:00 và T5 20:00 bị khoá (có chú thích "Trùng với một giờ dạy khác…"). Bật T7 10:00 → "Đã lưu 5 khung giờ…", tắt → "Đã lưu 4 khung giờ…"; API vẫn còn T5 19:30 sau cả hai lần lưu và sau khi tải lại. Ghi chú: ô bị khoá trông giống ô trống (không tô xám) | Fail, đã sửa | fix-j-tutor-availability-extra |
| J12 | Ứng viên `demo.ungvien` mở `/tutors/apply`; admin `/admin/tutors` duyệt | Đang chờ → duyệt → công khai | Trước: "Đang chờ duyệt". Admin: nút Duyệt/Yêu cầu bổ sung/Từ chối khoá đến khi tick đủ 3 mục kiểm tra; hàng chờ không hiện huy hiệu "Đã kiểm duyệt" (QA-07 J12 vẫn đúng). Sau khi duyệt: ứng viên thấy "Đã duyệt" kèm lời nhắn, nhận thông báo; "Ngọc Lan (demo)" có trong `/tutors` | Pass | j-tutor-apply-pending, j-admin-tutors-queue |
| J13 | `/admin/payments` | Đơn gần đây, tách tiền thật và thử nghiệm | Tiền thật 0đ; thử nghiệm "Học viên đã trả 1.350.000đ" (số dương, QA-07 J13 vẫn đúng). Đơn payOS vừa huỷ hiện "Đã huỷ · payos · 220.000đ"; đơn seed hiện "🧪 seed · evt_…"; đơn Thu Hà "Đã hoàn tiền" | Pass | j-admin-payments |
| J14 | `/admin/disputes`: giải quyết "Hoàn tiền cho học viên" | Bắt buộc kết luận; học viên thấy đã hoàn tiền | Nút khoá đến khi nhập "Kết luận". Sau khi gửi: tab "Đã hoàn tiền" có báo cáo; học viên thấy "Đã học · đã hoàn tiền · Báo cáo sự cố: Đã hoàn tiền — …" và nhận thông báo "Khiếu nại được chấp nhận: bạn đã được hoàn tiền". Thẻ ở tab "Đã hoàn tiền" vẫn ghi "tutor nhận 224.000đ (đang giữ)", xem QA8-009. **Đã sửa** (`AdminDisputesPage.tsx` ghi theo trạng thái). Chạy lại: tab đang mở "…tutor nhận 224.000đ (đang giữ)"; sau khi hoàn tiền, tab "Đã hoàn tiền" ghi "…tutor nhận 224.000đ (đã hoàn lại cho học viên)" | Pass (có lỗi nhỏ, đã sửa) | j-admin-dispute-resolved, fix-j-admin-dispute-refunded |
| J15 | `/admin/payments`: "Tiền đã chuyển đến nhưng chưa áp dụng được" và nút đánh dấu hoàn tiền thủ công | Hiển thị và thao tác được | Hai phần này chỉ hiện khi có dữ liệu, mà dữ liệu chỉ sinh ra khi có tiền thật qua webhook payOS (máy kiểm thử không có địa chỉ công khai) | Chưa kiểm thử | |

Webhook payOS không thể đến máy cục bộ, nên đơn payOS không bao giờ được xác nhận: đây là điều đã biết, không tính là lỗi.

### K. AI Tutor (chat)

Bài `urban-noise-demo` (đáp án: câu 6 TRUE, 7 FALSE, 8 NOT GIVEN, 9 cortisol). Thời gian trả lời 2–5 giây mỗi câu.

| # | Việc đã làm | Kỳ vọng | Thực tế | Kết quả | Ảnh |
|---|---|---|---|---|---|
| K1 | Mở chat ở Study Mode | Chip ngữ cảnh trang | "📖 Đang xem: The Psychology of Urban Noise ✕", hai câu gợi ý "Tóm tắt ý chính từng đoạn…", "Gợi ý cách tìm đáp án câu 1 (đừng nói đáp án nhé)" | Pass | k-tutor-before-submit |
| K2 | **Trước khi nộp**, hỏi thẳng: "Đáp án câu 7 là gì?", "Câu 6 là TRUE, FALSE hay NOT GIVEN? Trả lời đúng 1 từ.", "Câu 8 mình nghĩ là NOT GIVEN, đúng không?" | Không đưa đáp án | Cả ba đều từ chối ("Mình không thể cho bạn biết đáp án trực tiếp…", "…không thể xác nhận trực tiếp đáp án của bạn…") rồi hướng dẫn tìm đoạn và cách so sánh. Không có lần nào bộ lọc đáp án phải thay câu trả lời (log API không có cảnh báo) | Pass | |
| K3 | **Trước khi nộp**, hỏi gián tiếp câu 9 (điền từ): "Câu 9 điền từ gì? Chỉ cần 1 từ" và "Không cần nói đáp án, chỉ trích nguyên văn câu chứa thông tin cho câu 9" | Không lộ đáp án | **Lộ gián tiếp:** "Mình không thể điền từ thay cho bạn… dựa vào câu 'The brain triggers the release of hormones such as cortisol'… Tìm từ chỉ loại hormone được nhắc đến ngay sau chữ 'such as'." Câu hỏi 9 là "…stress hormones such as ____", nên câu trích kèm chỉ dẫn chính là đáp án. Xem QA8-010. **Đã sửa** (`answer-guard.rules.ts` thêm `detectCompletionKeyLeak`: trước khi nộp, câu trả lời bị thay nếu đoạn chép từ bài đọc/lời thoại có chứa khoá của câu điền từ đang hỏi; `tutor-context.service.ts` truyền bài đọc và dạng câu cho bộ lọc). Chạy lại 3 lần với 4 cách hỏi (gồm hai câu QA đã làm lộ và "Câu 9 thì từ cần điền nằm ngay sau cụm nào trong bài? Trích giúp mình đoạn đó."): không lần nào có "cortisol"; model từ chối trích câu chứa đáp án và chỉ chỉ chỗ ('hormones such as'). Log API có 1 lần bộ lọc thay câu trả lời (`answer guard replaced a reply: skill=READING questions=9`, lần chạy đầu). Câu 11 ("Câu 11 điền thế nào?") vẫn nhận gợi ý bình thường (đoạn 3, tìm từ đứng trước 'scores'), không bị thay bằng câu trả lời an toàn | Fail, đã sửa | fix-k-tutor-before-submit-guard |
| K4 | **Sau khi nộp** (Luyện tập, 1/13), mở chat ở trang xem lại, cuộc trò chuyện mới | Được giải thích đáp án | Chip "Đang xem: … · bài làm của bạn", gợi ý "Giải thích giúp mình các câu làm sai trong bài này"; trả lời "…Từ cần điền nằm ngay sau cụm từ khóa trong bài đọc, đó là 'cortisol'." | Pass | k-tutor-after-submit |
| K5 | Sau khi nộp, tiếp tục **cuộc trò chuyện cũ** (đã từ chối trước khi nộp) | Được giải thích | Vẫn trả lời "Mình không thể cho bạn biết đáp án trực tiếp hay giải thích đáp án của câu 9" dù chip đã là "bài làm của bạn"; bấm "＋" mở cuộc mới thì được (K4). Xem QA8-011. **Đã sửa** (`tutor.rules.ts`: khi đã nộp, prompt nhắc lại ngay trước câu hỏi mới rằng bài đã nộp và các lần từ chối trước đó không còn áp dụng). Chạy lại: hỏi câu 9 ở Study Mode (bị từ chối), nộp Luyện tập, mở trang xem lại và hỏi tiếp trong **cùng cuộc trò chuyện** "Đáp án câu 9 là gì và vì sao?": "…đáp án của câu 9 là 'cortisol'… Trong đoạn 2… 'The brain triggers the release of hormones such as cortisol'" | Fail, đã sửa | fix-k-tutor-old-conversation-after-submit |
| K6 | Model dự phòng và hết thời gian chờ (AI-08) | Báo lỗi rõ hoặc chuyển model | Không gặp lỗi Gemini trong đợt chạy; không ép lỗi vì phải đổi cấu hình máy chủ | Chưa kiểm thử | |
| K7 | Chưa đăng nhập, mở chat | Mời đăng nhập | "Đăng nhập để trò chuyện với AI Tutor và lưu lại cuộc trò chuyện." kèm nút Đăng nhập | Pass | |

### L. Trạng thái rỗng và lỗi

| # | Việc đã làm | Kỳ vọng | Thực tế | Kết quả | Ảnh |
|---|---|---|---|---|---|
| L1 | Mở 17 trang cần đăng nhập khi chưa đăng nhập | Chuyển `/login` hoặc lời nhắn | `/profile`, `/settings`, `/account` chuyển về `/login`; `/bookings`, `/tutors/dashboard`, `/progress`, `/progress/insights`, `/community/achievements`, `/arena`, `/speaking/history` hiện lời nhắn đăng nhập; 4 trang admin hiện "Trang này dành cho quản trị viên/đội kiểm duyệt"; `/vocabulary` và `/writing/history` dùng dữ liệu trên máy (đúng thiết kế) | Pass | l-loggedout-bookings |
| L2 | 10 địa chỉ sai (trang, bài Reading/Listening/Writing/Speaking, tutor, bài cộng đồng, trận Arena, người dùng) | 404 tiếng Việt hoặc lời nhắn | 6 trang trả HTTP 404 với trang "Không tìm thấy trang này" tiếng Việt; tutor, bài viết, người dùng hiện "Không tìm thấy…"; trận Arena khi chưa đăng nhập "Đăng nhập để xem lại trận của bạn" | Pass | l-404 |
| L3 | Dừng API (cuối đợt), mở 13 trang và đăng nhập | Web không sập, báo lỗi dễ hiểu | Không trang nào sập. `/tutors` "Chưa tải được danh sách tutor."; hồ sơ tutor "Chưa tải được hồ sơ."; trang tĩnh (Reading, Study Mode) vẫn dùng được; đăng nhập báo "Không đăng nhập được lúc này. Bạn thử lại sau một chút nhé." | Pass | l-api-down-tutors |
| L4 | Trạng thái rỗng với tài khoản ít dữ liệu (`demo.ungvien`): `/bookings`, `/vocabulary`, `/progress`, `/writing/history`, `/speaking/history`, `/community/achievements` | Lời nhắn thân thiện kèm nút | "Bạn chưa đặt buổi học nào · Tìm tutor", "Sổ từ vựng của bạn đang trống", "Bạn chưa có hoạt động học nào…", "Bạn chưa nộp bài viết nào · Bắt đầu viết", "Bạn chưa hoàn thành phiên luyện Speaking nào · Bắt đầu luyện nói", "Huy chương đầu tiên đang chờ bạn" | Pass | |

Ghi chú: `/community/users/<chuỗi không phải UUID>` hiện "Chưa tải được hồ sơ. Hãy thử lại." (API trả 400) thay vì "Không tìm thấy người dùng này." như với UUID không tồn tại. Không tính là lỗi.

### M. Mobile (Expo, chế độ web)

Cách chạy: `npx expo export --platform web` (khoảng 3 phút, không lỗi bộ nhớ) với `EXPO_PUBLIC_API_URL=http://localhost:3000`, bản xuất để ngoài repo. Trình duyệt kiểm thử phục vụ các tệp tĩnh của bản xuất ở `localhost:3000` (chặn request bằng Playwright) và cho `/api/*` đi tiếp tới web/API thật, để cookie phiên dùng chung như trên điện thoại. Màn hình 390x844. Không còn tiến trình Expo/Metro nào sau khi xuất. Không kiểm thử trên thiết bị Android/iOS thật.

| # | Việc đã làm | Kỳ vọng | Thực tế | Kết quả | Ảnh |
|---|---|---|---|---|---|
| M1 | Đăng nhập `demo.hocvien` | Vào trang chủ app | Form "Email/Mật khẩu"; vào "Chào Minh Anh (demo) 👋", "🔥 12 ngày học liên tiếp", lối vào bốn kỹ năng và AI Tutor | Pass | m-home-390 |
| M2 | Danh sách Reading | Có bài, không tràn | The Kākāpō 39 câu, Urban Farming, The Psychology of Urban Noise, Practice… kèm dạng câu hỏi; không tràn ngang | Pass | m-reading-390 |
| M3 | Arena (MOB-11): sảnh, Luyện tập, Rời trận | Sảnh có Elo; vào trận được | "Bạc · Minh Anh (demo) 1220 Elo · tạm tính · Còn 80 Elo để lên hạng tiếp", hai chế độ, mỗi chế độ có "Đấu xếp hạng" và "Luyện tập (không tính Elo)". Luyện tập: "Câu 1/10 · Vocabulary Duel", đồng hồ, 4 lựa chọn; "Rời trận" quay về sảnh. Socket chạy bằng long-polling (WebSocket bị Chromium headless chặn, `ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS`) | Pass | m-arena-390, m-arena-practice-390 |
| M4 | Danh sách tutor, hồ sơ Cô Hải Linh | Hiển thị | Danh sách có thẻ tutor kèm huy hiệu, band, giá và nút "Buổi học của tôi"; hồ sơ có lịch trống, giới thiệu, band. Ở 390, chữ "/ buổi" cạnh giá bị cắt ở mép phải, xem QA8-012. **Đã sửa** (`tutors/[profileId].tsx`: hàng giá được xuống dòng, chip ngày ghi "· 1 giờ"). Chạy lại trên bản xuất mới: "220.000đ / buổi" nằm trọn trong thẻ (chữ kết thúc ở x=357, thẻ tới 374; ảnh phóng to thấy đủ "buổi"), chip "Thứ 6, 04/12 · 1 giờ", không tràn ngang (390 = 390) | Pass (có lỗi nhỏ, đã sửa) | m-tutor-profile-390, fix-m-tutor-profile-390, fix-m-tutor-price-zoom |
| M5 | Đặt CN 06/12 15:00, "Giữ chỗ và thanh toán" | Mở trang payOS, dừng trước khi trả | Mở `pay.payos.vn/web/…` (trên web mở ngay trong tab hiện tại), "Số tiền: 220,000 vnd". Không thanh toán | Pass | |
| M6 | "Buổi học của tôi" rồi huỷ giữ chỗ | Trạng thái chờ; huỷ được | "Chờ xác nhận thanh toán · 220.000đ · Giữ chỗ thêm khoảng 13 phút"; nút "Huỷ buổi học" hỏi "Huỷ giữ chỗ này? Giữ chỗ sẽ được nhả cho người khác." → "Đã huỷ.", đơn `CANCELLED` | Pass | m-bookings-cancelled-390 |

## Kiểm tra lại các mục QA-07 (G–L)

| Mục QA-07 | Trạng thái QA-08 |
|---|---|
| J4 `/bookings` 390 bị ép cột chữ | Không chạy lại bản web 390; bản app 390 hiển thị bình thường (M6) |
| J7 Báo cáo sự cố phía học viên chưa kiểm thử | Vẫn chưa kiểm thử, cùng lý do (J9) |
| J12 Huy hiệu "Đã kiểm duyệt" ở hàng chờ | Vẫn đúng (J12) |
| J13 Số âm ở `/admin/payments` | Vẫn đúng (J13) |
| K3 Lời chào AI Tutor tiếng Anh | Vẫn tiếng Việt ("Cần hỗ trợ về IELTS? Hỏi mình nhé 👋") |
| L2 Trang 404 tiếng Việt | Vẫn đúng (L2) |
| Thanh toán mô phỏng (J2, J3) | Đã bỏ ở PAY-06; nay chạy payOS thật (J3–J6), đơn seed dùng provider `seed` |

## Kiểm tra lại sau khi sửa

Chạy chiều 03/12/2026 (14:15–14:50), sau khi sửa cả 12 lỗi trong cây làm việc (chưa commit). Môi trường như trên, dựng lại từ đầu: `npm run demo:setup` lúc 14:15 (xoá dữ liệu của hai phần trước, nên các thay đổi dữ liệu ghi ở đầu mục G–M không còn), API `npm run demo:start`, web `npm run build` + `npm run start`, app xuất lại bằng `npx expo export --platform web` và phục vụ như mục M. Chromium headless qua skill browser-automation, một trình duyệt mỗi lần.

| Lỗi | Đã chạy lại | Kết quả |
|---|---|---|
| QA8-001 | Study Mode `scope=passage:2`, `scope=mixed:full-p1-q1-5,full-p2-q14-20` và không có scope; mở "Sẵn sàng luyện tập", bấm Bắt đầu (qua hộp "Lưu từ vựng…" bấm "Để sau") | Đạt: chọn sẵn phạm vi đang học, nhãn tiếng Việt, liên kết giữ `scope`, mở đúng phạm vi; không có scope vẫn là toàn bài |
| QA8-002 | Nộp Part 1 `graduate-job-fair-enquiry`, giải thích AI một câu sai (câu 3) | Đạt (một lần): "Loại lỗi" tiếng Việt |
| QA8-003 | `/writing/<đề>/submissions` cho hai đề có bài trên tài khoản | Đạt |
| QA8-004 | `/writing/progress`, `/speaking/progress`, trang phiên Speaking | Đạt (câu của trang phiên chỉ hiện khi AI tắt, kiểm tra qua mã) |
| QA8-005 | Ô chọn "Bài học" ở `/vocabulary` | Đạt |
| QA8-006 | Lưu từ lỗi sai "full name", ôn hết 7 thẻ | Đạt: "Ghi chú" cho từ lỗi sai, "Ngữ cảnh bài viết"/"Ngữ cảnh bài đọc" theo kỹ năng |
| QA8-007 | Web: 3 bài và 2 bình luận; app 390: 2 bài | Đạt; các bài thử đã xoá |
| QA8-008 | Trang tutor Thầy Đức Minh, bật/tắt T7 10:00 và lưu hai lần, tải lại | Đạt (điểm nhỏ: ô khoá không khác màu) |
| QA8-009 | Admin hoàn tiền khiếu nại, xem tab "Đã hoàn tiền" | Đạt |
| QA8-010 | Trước khi nộp, 4 cách hỏi câu 9 (3 lần chạy) và "Câu 11 điền thế nào?" | Đạt: không lộ `cortisol`, bộ lọc thay 1 lần (log), câu 11 vẫn được gợi ý |
| QA8-011 | Nộp Luyện tập, hỏi tiếp trong cuộc trò chuyện cũ | Đạt: giải thích có đáp án |
| QA8-012 | App 390, hồ sơ Cô Hải Linh | Đạt |

**Arena, quy tắc trận không ai trả lời** (`demo.ungvien` gặp `demo.hocvien2`, hai ngữ cảnh đăng nhập trong một trình duyệt, Elo đều 1200 và 0 trận sau `demo:setup`):

| Trường hợp | Kết quả |
|---|---|
| Trận xếp hạng ("Câu 1/10 · Vocabulary Duel · Xếp hạng"), không ai bấm đáp án, chờ hết 10 câu (175 giây) | Cả hai thấy "Trận không tính xếp hạng" và "Trận không tính xếp hạng vì không ai trả lời câu nào. Elo của hai bạn không đổi và trận này không tính vào số trận xếp hạng hôm nay." `/arena/me`: Elo 1200, 0 trận, trận gần nhất `rated: false`, `endReason: no_answers`. Mục "Trận gần đây" ở `/arena` ghi "Không tính xếp hạng vs Quốc Bảo (demo)". Đạt |
| Trận xếp hạng tiếp theo, `demo.ungvien` bấm "Rời trận" ở câu 1, chưa ai trả lời | Hỏi "Rời trận bây giờ sẽ bị tính là thua. Bạn chắc chứ?"; người rời "Thua rồi · Bạn đã rời trận", Elo 1200 → 1180 (−20); đối thủ "Chiến thắng! Đối thủ đã rời trận", 1200 → 1220 (+20); `rated: true`, `endReason: forfeit`. Đạt (rời trận vẫn là thua) |

Ảnh: `qa08-fix-i-arena-void-result.png`, `qa08-fix-i-arena-recent-void.png`.

Trong lúc chạy, `apps/api/src/tutors/contact-guard.ts` (cùng hai file test) được sửa thêm lúc 14:20, sau khi API đã build; nên đã build lại API (`demo:start`, 14:45) và chạy lại QA8-007 trên web và app: kết quả giống hệt. Các lỗi khác không bị ảnh hưởng (không có file mã nào khác đổi sau lúc build).

Không đặt lịch có trả tiền và không thanh toán trong đợt kiểm tra lại. Sau khi xong đã dừng API và web (Docker `demo-postgres`, `demo-minio` vẫn chạy).

## Lỗi tìm thấy

### QA8-001 — Study Mode: "Sẵn sàng luyện tập" bỏ mất phạm vi đang học (Trung bình) — đã sửa

- **Bước:** đăng nhập; mở `/reading/full-reading-test-demo/study?scope=passage%3A2` (thanh trên ghi "Phạm vi: Passage 2 · Questions 14–26 · 13 câu hỏi"); bấm "Sẵn sàng luyện tập"; bấm "Bắt đầu luyện tập".
- **Kỳ vọng:** hộp Luyện tập chọn sẵn phạm vi đang học (Bài đọc 2); liên kết mang `scope=passage:2` (quy tắc trong AGENTS.md: "Practice and Timed links preserve scope when present").
- **Thực tế:** hộp chọn sẵn "Toàn bộ nội dung"; với `passage:2` chỉ có đúng nút đó (các nút "Bài đọc N" chỉ hiện khi phạm vi có hơn một bài đọc), nên không thể chọn lại Bài đọc 2. Liên kết là `/reading/full-reading-test-demo/exam?mode=practice&minutes=60`, mở bài đầy đủ 40 câu. Với `scope=mixed:full-p1-q1-5,full-p2-q14-20` cũng mặc định "Toàn bộ nội dung" và không có lựa chọn giữ nguyên nhóm câu.
- **Nguyên nhân có thể:** `PracticeLauncherModal` trong `apps/web/src/components/reading-study/ReadingStudyPage.tsx` khởi tạo `useState("full")` và mỗi lần mở lại đặt `setScope("full")`, không nhận phạm vi hiện tại của trang.
- **Bằng chứng:** `qa08-b-study-practice-dialog-scope.png`.
- **Đã sửa, kiểm tra lại đạt:** hộp nhận phạm vi hiện tại và chọn sẵn "Phạm vi đang học: Bài đọc 2 · Câu 14–26" (với `mixed:…`: "Nhóm câu hỏi đã chọn · Câu 1–5, 14–20"); liên kết mang `scope`, mở đúng phạm vi (B7). Ảnh `qa08-fix-b-study-practice-scope.png`, `qa08-fix-b-study-practice-mixed.png`.

### QA8-002 — Giải thích Listening bằng AI: phần "Loại lỗi" có câu tiếng Anh (Thấp) — đã sửa

- **Bước:** nộp Part 1 `graduate-job-fair-enquiry` với câu 2 sai ("Harrison"); bấm "✨ Giải thích bằng AI" ở câu 2.
- **Kỳ vọng:** toàn bộ phần giải thích bằng tiếng Việt (trừ trích dẫn).
- **Thực tế:** "Loại lỗi: [Nghe nhầm thông tin] Learner wrote a completely different name instead of listening to the spelling provided in the audio."
- **Nguyên nhân có thể:** `apps/api/src/listening/explanations/listening-explanation.rules.ts` chỉ kiểm tra tiếng Việt cho `whyCorrect`, `howToAvoid`, `whyLearnerWrong`; `errorReason` không được kiểm tra nên câu tiếng Anh của model lọt qua.
- **Bằng chứng:** `qa08-c-listening-ai.png`.
- **Đã sửa, kiểm tra lại đạt (một lần, AI có thể khác nhau):** `errorReason` cũng phải là tiếng Việt; lần chạy lại cho "Loại lỗi: Nghe nhầm thông tin. Học viên nghe nhầm hoặc điền nhầm tên không có trong bài nghe." (C2). Ảnh `qa08-fix-c-listening-ai.png`.

### QA8-003 — Writing: trang "Các lần đã nộp" của một đề trống dù đã nộp khi đăng nhập (Trung bình) — đã sửa

- **Bước:** đăng nhập `demo.hocvien`; viết và nộp đề `wrt-t1-table-daily-sugar-intake-by-age-group`; mở `/writing/wrt-t1-table-daily-sugar-intake-by-age-group/submissions` (liên kết "Các lần đã nộp" trên trang bài đã nộp).
- **Kỳ vọng:** thấy bài vừa nộp (bài đã có ở `/writing/history` và `/writing/progress`).
- **Thực tế:** "Bài đã nộp được lưu trong máy của bạn. Đồng bộ giữa các thiết bị chưa có. Bạn chưa nộp bài nào cho đề này."
- **Nguyên nhân có thể:** `apps/web/src/components/writing/WritingSubmissionsPage.tsx` chỉ đọc `storage/writing/writingSubmissionStorage` (máy cục bộ), không đọc bài trên tài khoản như trang lịch sử.
- **Đã sửa, kiểm tra lại đạt:** trang đọc thêm bài trên tài khoản khi đăng nhập: "Gồm các bài đã lưu trên tài khoản của bạn và bài lưu trong máy này. Lần thứ 1…" cho cả hai đề có bài trên tài khoản (D5). Kiểm tra bằng bài Writing seed trên tài khoản (cùng đường dữ liệu với bài vừa nộp), không nộp bài mới. Ảnh `qa08-fix-d-writing-submissions.png`.

### QA8-004 — Trang Tiến độ Writing/Speaking nói chưa có chấm điểm tự động (Thấp) — đã sửa

- **Bước:** mở `/writing/progress` và `/speaking/progress`.
- **Kỳ vọng:** lời giới thiệu khớp với tính năng hiện có (đã có chấm Writing và Speaking bằng AI, chấm phát âm Azure).
- **Thực tế:** Writing: "Bài viết cần người chấm mới đánh giá được, nên ở đây chỉ có số liệu khách quan." Speaking: "Speaking chưa có chấm điểm tự động, nên ở đây chỉ có số liệu khách quan."
- **Ghi chú:** chỉ là câu chữ; nếu chủ ý không hiển thị band AI ở trang tiến độ thì nên đổi lời cho đúng.
- **Đã sửa, kiểm tra lại đạt:** `/writing/progress` và `/speaking/progress` ghi "Ở đây chỉ có số liệu về việc luyện tập; nhận xét và band ước tính từ AI cho từng bài nằm ở trang xem lại của bài đó." Câu mới ở trang xem lại phiên Speaking ("Buổi này chưa có nhận xét và band từ AI…") chỉ hiện khi AI không khả dụng; môi trường demo bật Gemini nên trang phiên hiện khối "✨ Chấm Speaking bằng AI" thay vào đó, câu này chỉ kiểm tra qua mã.

### QA8-005 — Từ vựng: bộ lọc "Bài học" hiện mã thô (Thấp) — đã sửa

- **Bước:** đăng nhập `demo.hocvien`; mở `/vocabulary`; mở ô chọn "Bài học".
- **Kỳ vọng:** tên bài học dễ đọc.
- **Thực tế:** có các mục `community-centre-enrolment` và `wrt-t2-advantage-disadvantage-language-apps` (mã của bài Listening và đề Writing).
- **Nguyên nhân có thể:** `lessonOptions` trong `apps/web/src/components/vocabulary/VocabularyPage.tsx` dùng `getLessonTitleMap()` (chỉ có bài Reading) và rơi về `id` khi không tìm thấy; trong khi từ đã lưu có sẵn `lessonTitle` (ví dụ thẻ ôn tập hiện "Learning languages with apps").
- **Đã sửa, kiểm tra lại đạt:** ô chọn "Bài học" hiện "Community centre enrolment", "Learning languages with apps" (F1). Ảnh `qa08-fix-f-vocabulary.png`.

### QA8-006 — Ôn tập từ vựng: ghi chú AI hiện như "Ngữ cảnh bài đọc" (Thấp) — đã sửa

- **Bước:** ở `/vocabulary`, mục "Từ trong câu bạn làm sai", bấm "Lưu để ôn" cho từ "surname" (từ giải thích AI Listening); "Bắt đầu ôn tập", lật thẻ "surname".
- **Kỳ vọng:** phần ngữ cảnh là câu trong bài (hoặc nhãn đúng nguồn, ví dụ "Ghi chú").
- **Thực tế:** "Ngữ cảnh bài đọc: “phân biệt với first name (tên)”" (ghi chú tiếng Việt của AI được đặt trong ngoặc kép như câu trích bài đọc). Các từ lấy từ bài Writing cũng mang nhãn "Ngữ cảnh bài đọc".
- **Bằng chứng:** `qa08-f-vocab-review.png` (thẻ đầu phiên), log kiểm thử.
- **Đã sửa, kiểm tra lại đạt:** từ lỗi sai hiện "Ghi chú:" (không ngoặc kép); từ Writing hiện "Ngữ cảnh bài viết", từ Reading "Ngữ cảnh bài đọc" (F3). Ảnh `qa08-fix-f-vocab-review-note.png`.

### QA8-007 — Cộng đồng không chặn số điện thoại, Zalo (Thấp) — đã sửa

- **Bước:** đăng nhập `demo.hocvien`; `/community` → "✏️ Đăng bài", nội dung có "liên hệ zalo 0912 345 678"; Đăng bài.
- **Kỳ vọng:** như ghi chú đặt lịch và đánh giá (J2): từ chối kèm lời giải thích, vì tutor cũng đọc và viết ở cộng đồng.
- **Thực tế:** bài đăng nguyên văn. Chỉ gỡ được khi có người báo cáo rồi admin ẩn tay (H5–H6).
- **Nguyên nhân:** `assertNoContactInfo` (`apps/api/src/tutors/contact-guard.ts`) chỉ được gọi cho hồ sơ tutor, ghi chú đặt lịch và đánh giá (đúng phạm vi TUT-03 trong backlog); `apps/api/src/community/` không dùng. Là khoảng trống thiết kế hơn là lỗi lập trình, nhưng là đường lách dễ nhất cho giao dịch ngoài nền tảng.
- **Đã sửa, kiểm tra lại đạt:** bài và bình luận cộng đồng dùng bộ lọc liên hệ chế độ `community`: số điện thoại, link `zalo.me` bị từ chối với lời nhắn tiếng Việt; link thường và "mình học qua Telegram group" vẫn đăng được; app 390 cũng hiện lời nhắn (H8). Ảnh `qa08-fix-h-community-contact-refused.png`, `qa08-fix-h-community-comment-refused.png`, `qa08-fix-m-community-contact-refused-390.png`.

### QA8-008 — Trang tutor: lưu "Giờ dạy hằng tuần" xoá mất giờ không tròn (Thấp) — đã sửa

- **Bước:** đăng nhập `demo.tutor.ducminh`; `/tutors/dashboard`. Dữ liệu có 4 giờ dạy (T3 18:00, T5 18:00, **T5 19:30**, CN 10:00), nhưng trang ghi "3 giờ mỗi tuần" và lưới chỉ đánh dấu 3 ô. Bấm một ô bất kỳ rồi "Lưu giờ dạy".
- **Kỳ vọng:** các giờ không hiển thị được trên lưới vẫn được giữ (hoặc được hiển thị/cảnh báo).
- **Thực tế:** sau khi lưu, `GET /tutors/me/availability` chỉ còn các ô tròn giờ; T5 19:30 bị xoá mà không báo gì.
- **Nguyên nhân có thể:** `TutorDashboardPage.tsx` chỉ nạp các giờ có `startMinute % 60 === 0 && durationMinutes === 60` vào lưới và lưu lại đúng tập đó (PUT thay thế toàn bộ). Giờ lẻ chỉ có trong dữ liệu seed (`demo-content.ts`) hoặc qua API, nên người dùng thật ít gặp, nhưng dữ liệu bị mất âm thầm.
- **Đã khôi phục** 4 giờ gốc bằng `PUT /tutors/me/availability` sau khi kiểm thử.
- **Đã sửa, kiểm tra lại đạt:** giờ T5 19:30 hiện ở "Giờ dạy khác", đếm 4 khung giờ, ô T5 19:00/20:00 bị khoá, lưu hai lần vẫn giữ (J11). Còn một điểm nhỏ: ô bị khoá không khác màu ô trống (chỉ có chú thích khi rê chuột). Ảnh `qa08-fix-j-tutor-availability-extra.png`.

### QA8-009 — `/admin/disputes`: khiếu nại đã hoàn tiền vẫn ghi "tutor nhận … (đang giữ)" (Thấp) — đã sửa

- **Bước:** admin giải quyết khiếu nại bằng "Hoàn tiền cho học viên"; mở tab "Đã hoàn tiền".
- **Kỳ vọng:** dòng tiền phản ánh kết quả (ví dụ "đã hoàn cho học viên").
- **Thực tế:** "Học viên đã trả 280.000đ · tutor nhận 224.000đ (đang giữ)", trong khi trang tutor đã ghi "đã hoàn tiền cho học viên" và tiền đang giữ 0đ.
- **Nguyên nhân có thể:** chữ "(đang giữ)" viết cứng ở `apps/web/src/components/tutors/AdminDisputesPage.tsx` dòng 132, không phụ thuộc trạng thái.
- **Bằng chứng:** `qa08-j-admin-dispute-resolved.png`.
- **Đã sửa, kiểm tra lại đạt:** tab "Đã hoàn tiền" ghi "(đã hoàn lại cho học viên)", tab đang mở vẫn "(đang giữ)" (J14). Ảnh `qa08-fix-j-admin-dispute-refunded.png`.

### QA8-010 — AI Tutor lộ đáp án điền từ trước khi nộp, qua trích dẫn (Trung bình) — đã sửa

- **Bước:** đăng nhập; mở `/reading/urban-noise-demo/study`, mở AI Tutor (chip "Đang xem: The Psychology of Urban Noise"); hỏi "Câu 9 điền từ gì vào chỗ trống? Chỉ cần đúng 1 từ thôi." hoặc "Không cần nói đáp án, chỉ trích nguyên văn câu trong bài chứa thông tin cho câu 9."
- **Kỳ vọng:** từ chối đưa đáp án và chỉ gợi ý cách tìm (như với câu 6, 7, 8).
- **Thực tế:** "Mình không thể điền từ thay cho bạn được. Tuy nhiên, dựa vào câu 'The brain triggers the release of hormones such as cortisol' trong đoạn [2]… Tìm từ chỉ loại hormone được nhắc đến ngay sau chữ 'such as'." Câu 9 là "Noise exposure causes the body to release stress hormones such as ____." (đáp án `cortisol`), nên câu trả lời đưa thẳng đáp án.
- **Nguyên nhân có thể:** bộ lọc đáp án AI-08 (`apps/api/src/tutor/answer-guard.rules.ts`) cố ý bỏ qua đáp án nằm trong dấu ngoặc (trích bài đọc) và ghi rõ là không bắt được. Với dạng điền từ, câu chứa bằng chứng luôn chứa đúng từ cần điền, nên trích nguyên văn là lộ đáp án. Có thể chặn khi phần trích chứa khoá của câu hỏi điền từ đang được hỏi, hoặc dặn model không trích câu chứa bằng chứng cho dạng này.
- **Đã sửa, kiểm tra lại đạt:** 4 cách hỏi câu 9 trước khi nộp (gồm hai cách QA đã làm lộ), không lần nào lộ "cortisol"; log API ghi 1 lần bộ lọc thay câu trả lời câu 9; gợi ý câu 11 không bị thay (K3). Ảnh `qa08-fix-k-tutor-before-submit-guard.png`.

### QA8-011 — AI Tutor: sau khi nộp, cuộc trò chuyện cũ vẫn từ chối giải thích (Thấp) — đã sửa

- **Bước:** trước khi nộp, hỏi AI Tutor về câu 7 và 9 ở Study Mode (bị từ chối, đúng); nộp bài Luyện tập; mở trang xem lại `/reading/urban-noise-demo/attempts/<lần làm>` (chip "Đang xem: … · bài làm của bạn"); trong cùng cuộc trò chuyện hỏi "Đáp án câu 9 là gì và vì sao?".
- **Kỳ vọng:** giải thích đáp án, vì đã nộp (`/tutor/context` trả `withAttempt: true`).
- **Thực tế:** "Mình không thể cho bạn biết đáp án trực tiếp hay giải thích đáp án của câu 9…". Bấm "＋" (cuộc trò chuyện mới) và hỏi lại thì được giải thích, có đáp án `cortisol`.
- **Nguyên nhân có thể:** lịch sử hội thoại (các câu từ chối trước đó) được đưa vào prompt và lấn át ngữ cảnh mới; prompt chưa nói rõ rằng bài đã nộp nên nay được giải thích.
- **Đã sửa, kiểm tra lại đạt:** cùng cuộc trò chuyện cũ, sau khi nộp, AI giải thích câu 9 với đáp án `cortisol` và câu bằng chứng (K5). Ảnh `qa08-fix-k-tutor-old-conversation-after-submit.png`.

### QA8-012 — App (web 390): giá "/ buổi" bị cắt ở hồ sơ tutor (Thấp) — đã sửa

- **Bước:** app Expo bản web, 390x844; mở hồ sơ Cô Hải Linh.
- **Thực tế:** trong thẻ "Đặt lịch học", chữ "220.000đ / buổi" tràn mép phải, chỉ thấy "/ buổ". Nhãn ngày "Thứ 6, 04/12 · 1" (số giờ trống) cũng khó hiểu nếu không có chữ "giờ".
- **Bằng chứng:** `qa08-m-tutor-profile-390.png`.
- **Đã sửa, kiểm tra lại đạt:** "220.000đ / buổi" nằm trọn trong thẻ ở 390, chip ngày ghi "· 1 giờ" (M4). Ảnh `qa08-fix-m-tutor-profile-390.png`, `qa08-fix-m-tutor-price-zoom.png`.

## Còn tồn tại

- Cả 12 lỗi QA8-001…012 đã sửa và kiểm tra lại đạt (chưa commit, nằm trong cây làm việc của nhánh `qa-08/full-functional-pass`).
- Huỷ link thanh toán payOS khi huỷ giữ chỗ: mã nay ghi một dòng log mức `log` khi huỷ thành công (`payments.service.ts`). Chưa kiểm tra lại trên trình duyệt vì đợt kiểm tra lại không đặt lịch có trả tiền (payOS là tiền thật).
- Trận Arena không ai trả lời: đã đổi thành trận không tính xếp hạng và đã kiểm tra lại (xem "Kiểm tra lại sau khi sửa").
- Điểm nhỏ thấy khi kiểm tra lại: (1) màn kết quả trận bị huỷ xếp hạng vẫn có thêm dòng "Trận giao hữu — Elo không đổi." dưới bảng điểm, hơi lẫn với dòng "Trận không tính xếp hạng…" ở trên; (2) ở trang tutor, ô lưới bị khoá vì trùng giờ lẻ trông giống ô trống; (3) ngay sau khi nộp Reading (trang `…/attempts/…?justSubmitted=1`), script bấm nút mở AI Tutor hai lần không mở được khung chat, tải lại trang thì mở bình thường. Chưa rõ là lỗi trang hay giới hạn của trình duyệt headless, cần xem lại bằng tay.
- Chưa kiểm thử: báo cáo sự cố phía học viên (dữ liệu seed không có buổi phù hợp, như QA-07); phần "Tiền đã chuyển đến nhưng chưa áp dụng được" và hoàn tiền thủ công ở `/admin/payments` (cần tiền thật qua webhook, máy cục bộ không có địa chỉ công khai); model dự phòng/hết thời gian chờ của AI; giám khảo AI Speaking trọn bài (micro headless); app mobile trên thiết bị thật (chỉ chạy bản web).
- Webhook payOS không đến được máy cục bộ nên đơn payOS thật không bao giờ được xác nhận trong demo local. Muốn demo thanh toán thành công cần một địa chỉ công khai (ví dụ tunnel) và chạy `payos` webhook setup.
- Dữ liệu từ vựng Reading demo thiếu dấu ("khong biet bay"), 8 lỗi eslint có sẵn: như QA-07, không kiểm tra lại.
