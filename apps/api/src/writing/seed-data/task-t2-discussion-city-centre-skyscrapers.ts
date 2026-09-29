import type { SeedWritingTask } from "./types";

export const taskT2DiscussionCityCentreSkyscrapers: SeedWritingTask = {
  slug: "wrt-t2-discussion-city-centre-skyscrapers",
  title: "Building tall towers in city centres",
  task: 2,
  category: "DISCUSSION",
  topic: "Cities",
  difficulty: "HARD",
  estimatedBand: "6.5-7.5",

  promptText:
    "Some people think that building more tall apartment towers in city centres is necessary to solve housing shortages. Others think this damages the character and history of a city and should be avoided. Discuss both these views and give your own opinion.",
  instruction:
    "Give reasons for your answer and include any relevant examples from your own knowledge or experience.",
  minimumWords: 250,
  recommendedMinutes: 40,

  requirements: [
    "Trình bày đầy đủ cả hai phía: cần thiết cho nhà ở, và gây hại cho bản sắc/lịch sử đô thị — trước khi đưa quan điểm riêng.",
    "Không được biến bài thành một bài OPINION một chiều — cả hai lý lẽ phải được phát triển ngang nhau.",
    "Ý kiến cá nhân phải trả lời trực tiếp câu hỏi: xây thêm nhà cao tầng ở trung tâm thành phố — nên hay không, hay có điều kiện gì.",
  ],
  outline: [
    "Mở bài: diễn giải lại vấn đề thiếu nhà ở và tranh luận về nhà cao tầng, không nêu quan điểm ở đây.",
    "Thân bài 1: lý lẽ ủng hộ xây nhà cao tầng (đáp ứng nhu cầu nhà ở, tận dụng đất trung tâm).",
    "Thân bài 2: lý lẽ phản đối (phá vỡ cảnh quan, ảnh hưởng di tích lịch sử, mật độ dân số quá cao).",
    "Kết bài: nêu ý kiến riêng — có thể ủng hộ có điều kiện (VD: xây ở khu quy hoạch riêng, giữ khu phố cổ) và giải thích ngắn gọn.",
  ],
  keyIdeas: [
    "Nhà cao tầng tận dụng quỹ đất hạn chế ở trung tâm để đáp ứng nhu cầu nhà ở ngày càng tăng.",
    "Xây dựng thiếu kiểm soát có thể phá vỡ cảnh quan và làm mất đi các công trình/khu phố có giá trị lịch sử.",
    "Có thể phân vùng: cho phép nhà cao tầng ở một số khu vực nhất định, bảo tồn nghiêm ngặt khu di sản.",
    "Mật độ dân số cao ở trung tâm cũng gây áp lực lên hạ tầng giao thông và dịch vụ công cộng.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
