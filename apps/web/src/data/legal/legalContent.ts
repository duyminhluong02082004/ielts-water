/**
 * DOC-06 — the Terms and Privacy text, as authored data.
 *
 * Kept as data rather than JSX for the same reason Reading lessons and Writing
 * prompts are: the wording is content that will be revised, and a reviewer
 * should be able to read it without reading markup. `lastUpdated` is here
 * because a legal notice with no date is one nobody can tell is current.
 *
 * **Every factual claim below was checked against the schema and the code**,
 * not written from memory. The data inventory in §privacy mirrors
 * `apps/api/prisma/schema.prisma` column for column, and the third-party
 * disclosure exists because `quick-translate` genuinely sends selected text
 * to DeepL — which is the kind of thing a privacy notice is *for*, and the
 * kind of thing that gets left out when the notice is written by someone who
 * has not read the code.
 *
 * This is plain-language and truthful. It is **not** legally reviewed, and the
 * DOC-06 record says so rather than letting the page imply otherwise.
 */

export const LEGAL_LAST_UPDATED = "22/09/2026";

export type LegalSection = {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
};

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    heading: "Tóm lại",
    paragraphs: [
      "IELTS Water là một sản phẩm học tập do hai sinh viên xây dựng làm đồ án. Chúng tôi chỉ lưu những gì cần để việc học của bạn hoạt động: tài khoản, từ vựng bạn lưu, bài làm và bài viết của bạn.",
      "Chúng tôi không bán dữ liệu, không gắn quảng cáo, và hiện không dùng bất kỳ công cụ theo dõi hay phân tích hành vi nào.",
    ],
  },
  {
    heading: "Chúng tôi lưu những gì về tài khoản của bạn",
    bullets: [
      "Email của bạn — để đăng nhập và để nhận diện tài khoản.",
      "Mật khẩu ở dạng đã băm (scrypt) — chúng tôi không lưu và không thể đọc được mật khẩu gốc của bạn.",
      "Tên hiển thị, nếu bạn đặt.",
      "Vai trò (học viên / giáo viên / quản trị) và trạng thái xác minh email.",
      "Số lần đăng nhập sai gần đây và thời điểm mở khoá, để chặn việc dò mật khẩu.",
      "Thời điểm tạo tài khoản, và thời điểm tạm khoá nếu bạn chọn tạm khoá.",
    ],
  },
  {
    heading: "Chúng tôi lưu những gì về phiên đăng nhập",
    paragraphs: [
      "Mỗi lần bạn đăng nhập, chúng tôi tạo một phiên và lưu: thời điểm tạo, thời điểm hoạt động gần nhất, thời điểm hết hạn, và chuỗi User-Agent mà trình duyệt của bạn tự gửi kèm.",
      "Chuỗi User-Agent được lưu để bạn tự nhận ra phiên nào là của mình trong trang Tài khoản. Nó không bao giờ được dùng để xác thực.",
      "Chúng tôi chỉ lưu bản băm của mã phiên, không lưu mã phiên. Nếu cơ sở dữ liệu bị lộ, các phiên đang mở không dùng lại được.",
    ],
  },
  {
    heading: "Chúng tôi lưu những gì về việc học của bạn",
    bullets: [
      "Bài làm: kỹ năng, chế độ, bài học nào, câu trả lời của bạn, thời gian làm, điểm và band ước tính nếu có.",
      "Bản nháp đang làm, để bạn quay lại tiếp tục.",
      "Từ vựng bạn lưu: từ đó, ghi chú của bạn, trạng thái học, lịch ôn và lịch sử ôn tập.",
      "Bài viết bạn nộp, cùng ghi chú tự nhận xét của bạn.",
    ],
  },
  {
    heading: "Dữ liệu lưu ngay trong máy bạn",
    paragraphs: [
      "Một số phần hiện lưu trong trình duyệt của bạn (localStorage) thay vì trên máy chủ: bản nháp bài viết, bài viết đã nộp, và một phần dữ liệu từ vựng.",
      "Nghĩa là: chúng chỉ có trên thiết bị đó, chúng tôi không đọc được, và chúng sẽ mất nếu bạn xoá dữ liệu trình duyệt. Việc đồng bộ lên máy chủ đang được làm.",
    ],
  },
  {
    heading: "Bên thứ ba nhận dữ liệu của bạn",
    paragraphs: [
      "Tính năng Dịch nhanh gửi đoạn văn bản bạn chọn tới DeepL để dịch. Nghĩa là đoạn text đó rời khỏi hệ thống của chúng tôi và đi tới DeepL, theo chính sách của họ.",
      "Chúng tôi không gửi kèm email, tên hay bất kỳ thông tin nhận dạng nào của bạn trong yêu cầu đó — chỉ có đoạn văn bản và ngữ cảnh câu chứa nó.",
      "Ngoài DeepL, hiện không có bên thứ ba nào nhận dữ liệu của bạn. Không có Google Analytics, không có pixel quảng cáo, không có công cụ theo dõi.",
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
      "Xem và sửa tên hiển thị của bạn trong trang Tài khoản.",
      "Đổi mật khẩu. Khi đổi, mọi thiết bị khác sẽ bị đăng xuất.",
      "Xem danh sách phiên đăng nhập và đăng xuất các thiết bị khác.",
      "Tạm khoá tài khoản: bạn bị đăng xuất khỏi mọi nơi nhưng không mất gì, mở lại được bất cứ lúc nào.",
      "Xoá tài khoản: xoá vĩnh viễn tài khoản cùng toàn bộ từ vựng, bài làm và bài viết. Không hoàn tác được, và chúng tôi không giữ lại bản ẩn danh nào.",
    ],
  },
  {
    heading: "Chúng tôi giữ dữ liệu bao lâu",
    paragraphs: [
      "Đến khi bạn xoá tài khoản. Lúc đó dữ liệu học của bạn bị xoá cùng tài khoản trong một lần, không phải đánh dấu là đã xoá.",
      "Một ngoại lệ có chủ đích: danh sách từ vựng dùng chung. Nếu bạn và một người khác đều lưu từ “nocturnal”, bản thân từ đó tồn tại độc lập với cả hai người và không bị xoá khi một người rời đi. Bản ghi rằng *bạn* đã lưu nó thì bị xoá.",
      "Phiên đăng nhập hết hạn sau 30 ngày và bị xoá khi hết hạn.",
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
      "Đừng dùng sản phẩm để làm hỏng nó: dò mật khẩu, gọi API liên tục để quá tải, hay cố truy cập dữ liệu của người khác.",
    ],
  },
  {
    heading: "Nội dung học",
    paragraphs: [
      "Bài đọc, đề viết và phần từ vựng do nhóm tự viết cho dự án này, trừ những chỗ được ghi nguồn khác.",
      "Bốn tiêu chí IELTS được trình bày lại bằng tiếng Việt như một cách để bạn tự đọc lại bài của mình. Đó không phải văn bản band descriptor chính thức của IELTS, và sản phẩm này không liên kết với IELTS, Cambridge, IDP hay British Council.",
    ],
  },
  {
    heading: "Điều sản phẩm này không làm",
    paragraphs: [
      "Nó không chấm điểm bài viết của bạn và không đưa ra band score cho bài viết. Nó cũng không dự đoán điểm IELTS thật của bạn.",
      "Band ước tính ở phần Reading là một con số quy đổi từ số câu đúng, để bạn có cảm giác về mức độ — không phải kết quả thi.",
      "Nội dung và bài tập của bạn là của bạn. Chúng tôi không dùng chúng để huấn luyện bất cứ thứ gì.",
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
      "Nếu các điều khoản này thay đổi theo cách đáng kể, ngày cập nhật ở đầu trang sẽ đổi. Chúng tôi chưa có hệ thống gửi email, nên hiện chưa thông báo được qua email — đó là một hạn chế thật, không phải một lựa chọn.",
    ],
  },
];
