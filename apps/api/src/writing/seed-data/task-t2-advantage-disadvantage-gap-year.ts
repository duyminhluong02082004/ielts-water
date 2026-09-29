import type { SeedWritingTask } from "./types";

// Ported from apps/web/src/data/writing/prompts/t2-advantage-disadvantage-gap-year.ts
// (WRT-02) — same content, same provenance, migrated into the DB seed shape,
// not rewritten.
export const taskT2AdvantageDisadvantageGapYear: SeedWritingTask = {
  slug: "wrt-t2-advantage-disadvantage-gap-year",
  title: "A year off before university",
  task: 2,
  category: "ADVANTAGE_DISADVANTAGE",
  variant: "BOTH",
  topic: "Society",
  difficulty: "MEDIUM",
  estimatedBand: "5.5-6.5",

  promptText:
    "In some countries, young people are encouraged to take a year off between finishing school and starting university, in order to work or travel. What are the advantages and disadvantages of this for young people?",
  instruction:
    "Give reasons for your answer and include any relevant examples from your own knowledge or experience.",
  minimumWords: 250,
  recommendedMinutes: 40,

  requirements: [
    "Nêu ưu điểm và nhược điểm — cả hai, với mức độ phát triển tương đương.",
    "Đề hỏi 'What are the advantages and disadvantages' — KHÔNG hỏi bên nào lớn hơn. Bạn không bắt buộc phải phán quyết. Có thể nêu ý kiến ở kết bài nếu muốn, nhưng không được biến cả bài thành bài tranh luận một chiều.",
    "Đề nói 'for young people' — ưu nhược điểm phải là *đối với người trẻ*, không phải đối với trường đại học hay xã hội.",
  ],
  outline: [
    "Mở bài: diễn đạt lại xu hướng, nói rõ bài sẽ bàn cả hai mặt.",
    "Thân bài 1: ưu điểm — hai ý, mỗi ý giải thích và có ví dụ.",
    "Thân bài 2: nhược điểm — hai ý, cân đối với đoạn trên.",
    "Kết bài: tóm lại hai mặt; có thể thêm một câu về điều kiện để năm nghỉ có ích.",
  ],
  keyIdeas: [
    "Ưu điểm: hiểu rõ hơn mình muốn học gì trước khi cam kết; kinh nghiệm làm việc và kỹ năng sống; động lực học cao hơn khi quay lại.",
    "Nhược điểm: mất thói quen học, khó quay lại; chi phí nếu đi du lịch; áp lực khi bạn bè đã đi trước một năm.",
    "Kết quả phụ thuộc nhiều vào việc năm đó được dùng như thế nào — có kế hoạch hay chỉ để trôi.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
