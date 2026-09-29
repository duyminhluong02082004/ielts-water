import type { SeedWritingTask } from "./types";

export const taskT2TwoPartDecliningHandwritingSkills: SeedWritingTask = {
  slug: "wrt-t2-two-part-declining-handwriting-skills",
  title: "Children's handwriting skills declining",
  task: 2,
  category: "TWO_PART",
  topic: "Education",
  difficulty: "MEDIUM",
  estimatedBand: "6.0-7.0",

  promptText:
    "In many countries, children now type on keyboards and touchscreens from a very young age and spend far less time practising handwriting. Why do you think this is happening? Should schools still make handwriting practice a priority?",
  instruction:
    "Give reasons for your answer and include any relevant examples from your own knowledge or experience.",
  minimumWords: 250,
  recommendedMinutes: 40,

  requirements: [
    "Đây là đề hai phần: (1) lý do vì sao trẻ em ít luyện viết tay hơn, và (2) liệu trường học có nên vẫn coi trọng việc luyện viết tay.",
    "Cả hai câu hỏi phải được trả lời rõ ràng, tốt nhất là mỗi câu một đoạn thân bài riêng, không gộp chung mơ hồ.",
    "Câu hỏi thứ hai yêu cầu một quan điểm cá nhân (nên hay không nên) — phải nêu rõ lập trường, không né tránh.",
    "Không được chỉ trả lời một trong hai câu rồi bỏ qua câu còn lại.",
  ],
  outline: [
    "Mở bài: diễn đạt lại hiện tượng trẻ em viết tay ít hơn, nêu rằng bài sẽ trả lời cả hai câu hỏi.",
    "Thân bài 1 (nguyên nhân): thiết bị điện tử xuất hiện sớm trong học tập và giải trí, trường học tăng cường dùng máy tính bảng, bài tập online thay bài viết tay.",
    "Thân bài 2 (quan điểm về việc có nên ưu tiên): nêu lập trường — ví dụ vẫn nên duy trì ở mức độ nào đó vì lợi ích vận động tinh và ghi nhớ, nhưng không cần chiếm phần lớn thời lượng như trước.",
    "Kết bài: tóm tắt ngắn gọn nguyên nhân đã nêu và nhắc lại lập trường ở câu hỏi thứ hai.",
  ],
  keyIdeas: [
    "Viết tay được cho là giúp trẻ ghi nhớ thông tin tốt hơn so với gõ phím, theo một số nghiên cứu giáo dục.",
    "Kỹ năng gõ phím nhanh và chính xác lại là yêu cầu thực tế của phần lớn công việc văn phòng sau này.",
    "Trường học có thể chọn giải pháp trung dung: dạy viết tay cơ bản ở tiểu học rồi chuyển dần sang gõ phím ở cấp cao hơn.",
    "Áp lực thi cử viết tay (như một số kỳ thi quốc gia) vẫn khiến việc luyện viết tay chưa thể bị loại bỏ hoàn toàn.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
