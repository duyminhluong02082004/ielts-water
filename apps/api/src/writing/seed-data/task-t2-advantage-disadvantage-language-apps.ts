import type { SeedWritingTask } from "./types";

// Ported from apps/web/src/data/writing/prompts/t2-advantage-disadvantage-language-apps.ts
// (WRT-02) — same content, same provenance, migrated into the DB seed shape,
// not rewritten.
export const taskT2AdvantageDisadvantageLanguageApps: SeedWritingTask = {
  slug: "wrt-t2-advantage-disadvantage-language-apps",
  title: "Learning languages with apps",
  task: 2,
  category: "ADVANTAGE_DISADVANTAGE",
  variant: "OUTWEIGH",
  topic: "Technology",
  difficulty: "MEDIUM",
  estimatedBand: "6.0-7.0",

  promptText:
    "An increasing number of people are choosing to learn a foreign language through mobile applications rather than in a classroom with a teacher. Do the advantages of this development outweigh the disadvantages?",
  instruction:
    "Give reasons for your answer and include any relevant examples from your own knowledge or experience.",
  minimumWords: 250,
  recommendedMinutes: 40,

  requirements: [
    "Nêu ưu điểm và nhược điểm — cả hai, không được chỉ một bên.",
    "Đề hỏi 'outweigh' — tức là bạn PHẢI đưa ra phán quyết: ưu điểm lớn hơn, hay nhược điểm lớn hơn. Bài chỉ liệt kê hai bên mà không kết luận là chưa trả lời đề.",
    "Phán quyết đó nên xuất hiện ở mở bài và được khẳng định lại ở kết bài.",
  ],
  outline: [
    "Mở bài: diễn đạt lại xu hướng, rồi nêu rõ bạn cho rằng ưu điểm hay nhược điểm lớn hơn.",
    "Thân bài 1: bên bạn cho là *nhỏ hơn* — trình bày công bằng, kèm ví dụ. Viết bên này trước để đoạn sau có sức nặng hơn.",
    "Thân bài 2: bên bạn cho là *lớn hơn* — giải thích tại sao nó quan trọng hơn bên kia, không chỉ nhiều hơn.",
    "Kết bài: khẳng định lại phán quyết.",
  ],
  keyIdeas: [
    "Ưu điểm: học được mọi lúc mọi nơi, chi phí thấp hoặc miễn phí, lặp lại không giới hạn mà không ngại.",
    "Nhược điểm: không ai sửa lỗi phát âm và cách dùng trong ngữ cảnh thật; dễ bỏ dở vì không có ai theo dõi; hội thoại với máy khác hội thoại với người.",
    "Câu trả lời có thể phụ thuộc mục tiêu: học để đi du lịch khác học để làm việc bằng ngôn ngữ đó.",
    "Bài mạnh hơn khi nói rõ *tại sao* một bên nặng hơn — ví dụ: nhược điểm có thể khắc phục bằng cách kết hợp, còn ưu điểm về chi phí thì lớp học không thể có.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
