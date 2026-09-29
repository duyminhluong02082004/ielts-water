import type { SeedWritingTask } from "./types";

export const taskT2OpinionSocialMediaRegulation: SeedWritingTask = {
  slug: "wrt-t2-opinion-social-media-regulation",
  title: "Regulating social media platforms",
  task: 2,
  category: "OPINION",
  topic: "Technology",
  difficulty: "MEDIUM",
  estimatedBand: "6.0-7.0",

  promptText:
    "Governments should have the power to control what information can and cannot be shared on social media platforms. To what extent do you agree or disagree?",
  instruction:
    "Give reasons for your answer and include any relevant examples from your own knowledge or experience.",
  minimumWords: 250,
  recommendedMinutes: 40,

  requirements: [
    "Nêu rõ bạn đồng ý hay không đồng ý với việc trao quyền kiểm soát nội dung mạng xã hội cho chính phủ, và ở mức độ nào.",
    "Giữ vững quan điểm đó xuyên suốt, kể cả khi bạn thừa nhận có rủi ro (ví dụ lạm quyền kiểm duyệt).",
    "Đề hỏi về quyền của *chính phủ*, không phải của các công ty mạng xã hội — đừng lạc sang việc tự kiểm duyệt của nền tảng.",
    "Nếu bạn đồng ý một phần, nói rõ loại nội dung nào chính phủ nên can thiệp (VD: tin giả, kích động bạo lực) và loại nào không nên.",
  ],
  outline: [
    "Mở bài: diễn giải lại tranh luận về vai trò của chính phủ trong việc kiểm soát nội dung mạng xã hội, rồi nêu quan điểm rõ ràng.",
    "Thân bài 1: lý do đầu tiên ủng hộ quan điểm — VD nếu đồng ý: ngăn tin giả/kích động thù hận; nếu không đồng ý: rủi ro kiểm duyệt chính trị.",
    "Thân bài 2: lý do thứ hai hoặc giới hạn/điều kiện của quan điểm (loại nội dung nào nên/không nên bị kiểm soát).",
    "Kết bài: khẳng định lại lập trường, không thêm ý mới.",
  ],
  keyIdeas: [
    "Kiểm soát nội dung có thể giảm tin giả và phát ngôn kích động thù hận lan truyền nhanh trên mạng xã hội.",
    "Trao quyền quá lớn cho chính phủ có thể dẫn đến kiểm duyệt ý kiến trái chiều hoặc đàn áp tự do ngôn luận.",
    "Có thể phân biệt giữa nội dung gây hại rõ ràng (tin giả về y tế, kêu gọi bạo lực) và ý kiến chính trị/xã hội thông thường.",
    "Một số nước dùng cơ chế giám sát độc lập thay vì để chính phủ trực tiếp quyết định.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
