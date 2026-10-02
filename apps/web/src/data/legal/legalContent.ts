/**
 * DOC-06 — the Terms, Privacy and AI policy text, as authored data.
 *
 * Kept as data rather than JSX for the same reason Reading lessons and Writing
 * prompts are: the wording is content that will be revised, and a reviewer
 * should be able to read it without reading markup. `lastUpdated` is here
 * because a legal notice with no date is one nobody can tell is current.
 *
 * **Every factual claim below was checked against the schema and the code**,
 * not written from memory — revised 02/10/2026 (ACC-11) for what the product
 * does now: AI features (Google Gemini), Speaking audio (Microsoft Azure AI
 * Speech), email codes (Gmail), profile pictures and recordings in object
 * storage, notifications. A notice that still says "we send nothing to anyone
 * but DeepL" after those shipped is exactly the kind a privacy notice must
 * not be.
 *
 * This is plain-language and truthful. It is **not** legally reviewed, and the
 * DOC-06 record says so rather than letting the page imply otherwise.
 */

export const LEGAL_LAST_UPDATED = "02/10/2026";

export type LegalSection = {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
};

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    heading: "Tóm lại",
    paragraphs: [
      "IELTS Water là một sản phẩm học tập do hai sinh viên xây dựng làm đồ án. Chúng tôi chỉ lưu những gì cần để việc học của bạn hoạt động: tài khoản, bài làm, bài viết, bản ghi âm Speaking, từ vựng bạn lưu và các thông báo của bạn.",
      "Một số tính năng gửi nội dung bạn làm tới dịch vụ AI và giọng nói bên ngoài để xử lý — mục “Bên thứ ba” bên dưới liệt kê đủ từng nơi và gửi gì.",
      "Chúng tôi không bán dữ liệu, không gắn quảng cáo, và không dùng công cụ theo dõi hay phân tích hành vi nào.",
    ],
  },
  {
    heading: "Chúng tôi lưu những gì về tài khoản của bạn",
    bullets: [
      "Email của bạn — để đăng nhập, nhận diện tài khoản và nhận mã xác thực.",
      "Mật khẩu ở dạng đã băm (scrypt) — chúng tôi không lưu và không thể đọc được mật khẩu gốc của bạn.",
      "Tên hiển thị, nếu bạn đặt.",
      "Ảnh đại diện, nếu bạn tải lên. Ảnh được cắt vuông và thu nhỏ còn 256×256 ngay trong trình duyệt của bạn trước khi gửi lên, rồi lưu trong kho lưu trữ tệp. Chỉ chính bạn (khi đã đăng nhập) mới tải được ảnh đó.",
      "Vai trò (học viên / giáo viên / quản trị) và trạng thái xác thực email.",
      "Mã xác thực 6 chữ số gửi qua email: chỉ lưu bản băm, hết hạn sau 10 phút, bị khoá sau 5 lần nhập sai.",
      "Số lần đăng nhập sai gần đây và thời điểm mở khoá, để chặn việc dò mật khẩu.",
      "Thời điểm tạo tài khoản, và thời điểm tạm khoá nếu bạn chọn tạm khoá.",
    ],
  },
  {
    heading: "Chúng tôi lưu những gì về phiên đăng nhập",
    paragraphs: [
      "Mỗi lần bạn đăng nhập, chúng tôi tạo một phiên và lưu: thời điểm tạo, thời điểm hoạt động gần nhất, thời điểm hết hạn, và chuỗi User-Agent mà trình duyệt của bạn tự gửi kèm. Nó được lưu để bạn tự nhận ra phiên nào là của mình trong Cài đặt, và không bao giờ được dùng để xác thực.",
      "Chúng tôi chỉ lưu bản băm của mã phiên. Nếu cơ sở dữ liệu bị lộ, các phiên đang mở không dùng lại được.",
      "Chúng tôi nhớ những trình duyệt bạn từng đăng nhập ở mức “Chrome trên Windows” (trình duyệt + hệ điều hành, không có số phiên bản), để báo cho bạn khi có đăng nhập từ một trình duyệt mới.",
    ],
  },
  {
    heading: "Chúng tôi lưu những gì về việc học của bạn",
    bullets: [
      "Bài làm: kỹ năng, chế độ, bài học nào, câu trả lời của bạn, thời gian làm, điểm và band quy đổi nếu có. Chuỗi ngày học và thời gian học được tính từ chính các bài làm này.",
      "Bản nháp đang làm, để bạn quay lại tiếp tục.",
      "Bài viết Writing bạn nộp, và kết quả AI chấm nếu bạn yêu cầu.",
      "Bản ghi âm Speaking (tệp âm thanh trong kho lưu trữ tệp), bản chép lời và kết quả chấm phát âm của từng bản ghi, phần tự đánh giá của bạn và nhận xét AI nếu bạn yêu cầu.",
      "Giải thích AI cho câu sai bạn đã yêu cầu. Một giải thích được dùng chung cho những người có cùng câu trả lời sai ở cùng một câu — nó không chứa gì về bạn.",
      "Các cuộc trò chuyện với AI Tutor.",
      "Từ vựng bạn lưu: từ đó, ghi chú của bạn, trạng thái học, lịch ôn và lịch sử ôn tập.",
      "Thông báo của bạn (đã đọc hay chưa) và cài đặt nhắc ôn từ vựng: bật/tắt, giờ nhắc và múi giờ của bạn.",
    ],
  },
  {
    heading: "Dữ liệu lưu ngay trong máy bạn",
    paragraphs: [
      "Một số phần lưu trong trình duyệt của bạn (localStorage): bản nháp bài Reading và Listening, lịch sử bài Reading (cũng được đồng bộ lên tài khoản khi bạn đăng nhập), một phần dữ liệu từ vựng của chế độ học Reading, bản sao bài Writing, và vài dấu nhỏ như lần cuối bạn xem chuỗi ngày học.",
      "Những phần đó chỉ có trên thiết bị đó, chúng tôi không đọc được, và chúng mất nếu bạn xoá dữ liệu trình duyệt.",
    ],
  },
  {
    heading: "Bên thứ ba nhận dữ liệu của bạn",
    paragraphs: [
      "Chúng tôi không gửi kèm email hay tên của bạn tới bất kỳ dịch vụ AI nào dưới đây — chỉ nội dung cần xử lý.",
    ],
    bullets: [
      "Google (Gemini API) — cho các tính năng AI: câu hỏi, đoạn bài đọc hoặc lời thoại liên quan và câu trả lời của bạn (giải thích câu sai Reading/Listening); đề và bài viết của bạn (chấm Writing); bản chép lời câu trả lời Speaking — không phải tệp âm thanh (nhận xét Speaking); tin nhắn bạn gửi AI Tutor. Chúng tôi dùng gói miễn phí của Gemini API; theo điều khoản của Google cho gói này, Google có thể dùng nội dung gửi tới để cải thiện sản phẩm của họ. Vì vậy, đừng viết thông tin cá nhân nhạy cảm vào bài làm hay tin nhắn.",
      "Microsoft (Azure AI Speech) — tệp âm thanh của bản ghi Speaking, để chép lời và chấm phát âm.",
      "Google (Gmail) — để gửi email mã xác thực và mã đặt lại mật khẩu. Địa chỉ email của bạn và nội dung email đó đi qua máy chủ thư của Google.",
      "DeepL — tính năng Dịch nhanh gửi đoạn văn bản bạn chọn (và câu chứa nó) để dịch.",
      "Kho lưu trữ tệp tương thích S3 (Cloudflare R2 khi chạy chính thức) — nơi lưu tệp ghi âm Speaking và ảnh đại diện. Chỉ máy chủ của chúng tôi đọc được; bạn nghe lại bản ghi qua đường dẫn ngắn hạn chỉ cấp cho chính bạn.",
      "Ngoài những nơi trên, không có bên nào khác nhận dữ liệu của bạn. Không có Google Analytics, không có pixel quảng cáo, không có công cụ theo dõi.",
    ],
  },
  {
    heading: "Cookie",
    paragraphs: [
      "Chúng tôi dùng đúng một cookie: cookie phiên đăng nhập. Nó là httpOnly (JavaScript không đọc được) và SameSite=Lax.",
      "Không có cookie quảng cáo, không có cookie theo dõi. Vì vậy cũng không có banner xin phép cookie — không có gì để xin phép.",
    ],
  },
  {
    heading: "Bạn kiểm soát được những gì",
    bullets: [
      "Sửa tên hiển thị, thêm, đổi hoặc gỡ ảnh đại diện trong Hồ sơ.",
      "Bật hoặc tắt nhắc ôn từ vựng và chọn giờ nhắc trong Cài đặt. Thông báo bảo mật (đổi mật khẩu, đăng nhập mới) thì luôn được gửi.",
      "Đổi mật khẩu. Khi đổi, mọi thiết bị khác sẽ bị đăng xuất.",
      "Xem danh sách phiên đăng nhập và đăng xuất các thiết bị khác.",
      "Tạm khoá tài khoản: bạn bị đăng xuất khỏi mọi nơi nhưng không mất gì, mở lại được bất cứ lúc nào.",
      "Xoá tài khoản: xoá vĩnh viễn tài khoản cùng toàn bộ bài làm, bài viết, từ vựng, thông báo, các tệp ghi âm và ảnh đại diện trong kho lưu trữ. Không hoàn tác được, và chúng tôi không giữ lại bản ẩn danh nào.",
    ],
  },
  {
    heading: "Chúng tôi giữ dữ liệu bao lâu",
    paragraphs: [
      "Đến khi bạn xoá tài khoản. Lúc đó dữ liệu học của bạn bị xoá cùng tài khoản trong một lần, không phải đánh dấu là đã xoá; tệp ghi âm và ảnh đại diện bị xoá khỏi kho lưu trữ trước, và nếu việc đó thất bại thì tài khoản chưa bị xoá để bạn thử lại.",
      "Hai ngoại lệ có chủ đích, vì chúng không chứa gì về bạn: danh sách từ vựng dùng chung (nếu bạn và người khác cùng lưu từ “nocturnal”, bản thân từ đó vẫn còn, còn bản ghi rằng bạn đã lưu nó thì bị xoá), và các giải thích AI dùng chung cho một câu trả lời sai.",
      "Phiên đăng nhập hết hạn sau 30 ngày. Mã xác thực email hết hạn sau 10 phút.",
    ],
  },
  {
    heading: "Điều chúng tôi phải nói thẳng",
    paragraphs: [
      "Đây là đồ án sinh viên, không phải một dịch vụ thương mại có đội ngũ pháp lý. Văn bản này được viết trung thực dựa trên đúng những gì mã nguồn đang làm, nhưng nó chưa được luật sư rà soát.",
      "Nếu bạn cần đảm bảo mức doanh nghiệp về xử lý dữ liệu, sản phẩm này hiện chưa phù hợp.",
    ],
  },
];

export const TERMS_SECTIONS: LegalSection[] = [
  {
    heading: "Đây là gì",
    paragraphs: [
      "IELTS Water là công cụ luyện IELTS do hai sinh viên xây dựng làm đồ án tốt nghiệp. Bạn dùng miễn phí.",
      "Vì là đồ án, sản phẩm có thể thay đổi, tạm dừng hoặc mất dữ liệu trong quá trình phát triển. Chúng tôi cố gắng không để điều đó xảy ra, nhưng không cam kết như một dịch vụ thương mại.",
    ],
  },
  {
    heading: "Tài khoản của bạn",
    bullets: [
      "Bạn chịu trách nhiệm giữ mật khẩu của mình. Nếu nghi ngờ bị lộ, hãy đổi mật khẩu — việc đó đăng xuất mọi thiết bị khác.",
      "Một người một tài khoản. Đừng dùng chung tài khoản, vì tiến độ học sẽ lẫn vào nhau.",
      "Ảnh đại diện phải là ảnh bạn có quyền dùng, và không phản cảm.",
      "Đừng dùng sản phẩm để làm hỏng nó: dò mật khẩu, gọi API liên tục để quá tải, cố truy cập dữ liệu của người khác, hay cố vượt giới hạn dùng AI mỗi ngày.",
    ],
  },
  {
    heading: "Nội dung học",
    paragraphs: [
      "Bài đọc, đề viết, đề Speaking và phần từ vựng do nhóm tự viết cho dự án này, trừ những chỗ được ghi nguồn khác.",
      "Bốn tiêu chí IELTS được trình bày lại bằng tiếng Việt như một cách để bạn tự đọc lại bài của mình. Đó không phải văn bản band descriptor chính thức của IELTS, và sản phẩm này không liên kết với IELTS, Cambridge, IDP hay British Council.",
    ],
  },
  {
    heading: "Ghi âm",
    paragraphs: [
      "Chỉ ghi âm giọng của chính bạn. Bản ghi được dùng để bạn nghe lại, chấm phát âm và — nếu bạn yêu cầu — để AI nhận xét.",
    ],
  },
  {
    heading: "Điều sản phẩm này không làm",
    paragraphs: [
      "Nó không cho bạn điểm IELTS thật và không dự đoán điểm thi thật của bạn.",
      "Band ở Reading và Listening là con số quy đổi từ số câu đúng; band ở Writing và Speaking là ước tính của AI. Tất cả chỉ để bạn có cảm giác về mức độ — không phải kết quả thi. Xem Chính sách AI để biết AI được dùng thế nào và giới hạn của nó.",
      "Chúng tôi không dùng bài làm của bạn để huấn luyện mô hình nào. (Nội dung gửi tới dịch vụ AI bên ngoài chịu điều khoản của bên đó — xem Chính sách quyền riêng tư.)",
    ],
  },
  {
    heading: "Dữ liệu của bạn",
    paragraphs: [
      "Xem Chính sách quyền riêng tư. Phần ngắn: bạn xem, sửa, tạm khoá và xoá được, và xoá là xoá thật.",
    ],
  },
  {
    heading: "Thay đổi",
    paragraphs: [
      "Nếu các điều khoản này thay đổi theo cách đáng kể, ngày cập nhật ở đầu trang sẽ đổi. Chúng tôi không gửi email quảng bá, nên không thông báo thay đổi qua email.",
    ],
  },
];

export const AI_POLICY_SECTIONS: LegalSection[] = [
  {
    heading: "AI làm gì trong IELTS Water",
    bullets: [
      "Giải thích câu bạn làm sai ở Reading và Listening — dựa trên chính đoạn bài đọc hoặc lời thoại.",
      "Chấm bài Writing theo bốn tiêu chí IELTS, kèm band ước tính và gợi ý sửa.",
      "Nhận xét câu trả lời Speaking từ bản chép lời của bạn. Phát âm do Azure AI Speech chấm riêng từng từ.",
      "AI Tutor: trả lời câu hỏi học IELTS của bạn.",
    ],
  },
  {
    heading: "AI chỉ chạy khi bạn yêu cầu",
    paragraphs: [
      "Giải thích, chấm Writing, nhận xét Speaking và AI Tutor chỉ chạy khi bạn bấm yêu cầu hoặc gửi tin nhắn. Ngoại lệ duy nhất: mỗi bản ghi Speaking được chép lời và chấm phát âm tự động ngay sau khi lưu, vì đó là cách bạn nghe lại và thấy từ nào phát âm chưa chuẩn.",
    ],
  },
  {
    heading: "Đáp án chính thức luôn đúng hơn AI",
    bullets: [
      "Giải thích AI không được phép mâu thuẫn với đáp án đã lưu. Nếu mô hình cho rằng đáp án sai, giải thích đó bị loại, không hiện cho bạn.",
      "Mọi trích dẫn trong giải thích phải có thật trong đoạn bài đọc hoặc lời thoại được nêu. Trích dẫn bịa ra bị loại.",
      "Nếu không đủ bằng chứng để giải thích, AI nói thẳng là không đủ bằng chứng, thay vì đoán.",
    ],
  },
  {
    heading: "Giới hạn của AI",
    bullets: [
      "Band Writing và Speaking là ước tính của AI, không phải điểm IELTS. Phát âm không bao giờ được quy ra band — điểm phát âm của Azure không phải thang IELTS.",
      "AI có thể sai. Hãy đối chiếu với đoạn trích, đáp án và cảm nhận của chính bạn; coi nhận xét AI là gợi ý để luyện, không phải phán quyết.",
      "AI không thay thế giáo viên hay giám khảo thật.",
    ],
  },
  {
    heading: "Dữ liệu gửi tới AI",
    paragraphs: [
      "Nội dung cần xử lý được gửi tới Google Gemini API (giải thích, chấm Writing, nhận xét Speaking, AI Tutor) và Microsoft Azure AI Speech (âm thanh bản ghi Speaking). Email và tên của bạn không được gửi kèm.",
      "Chúng tôi dùng gói miễn phí của Gemini API; theo điều khoản của Google, nội dung gửi tới gói này có thể được Google dùng để cải thiện sản phẩm của họ. Đừng đưa thông tin cá nhân nhạy cảm vào bài viết, câu trả lời hay tin nhắn. Chi tiết đầy đủ ở Chính sách quyền riêng tư.",
    ],
  },
  {
    heading: "Giới hạn sử dụng mỗi ngày",
    paragraphs: ["Để mọi người cùng dùng được trong hạn mức AI miễn phí, mỗi tài khoản có giới hạn trong 24 giờ:"],
    bullets: [
      "30 lượt giải thích Reading và 30 lượt giải thích Listening.",
      "10 lượt chấm Writing và 10 lượt nhận xét Speaking.",
      "40 tin nhắn AI Tutor.",
      "Khi dịch vụ AI quá tải, yêu cầu được xếp hàng và tự thử lại; bạn nhận thông báo trên chuông khi kết quả sẵn sàng.",
    ],
  },
];
