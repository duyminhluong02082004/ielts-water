import type { SeedWritingTask } from "./types";

// Ported from apps/web/src/data/writing/prompts/t2-opinion-choose-where-to-work.ts
// (WRT-02) — same content, same provenance, migrated into the DB seed shape,
// not rewritten.
export const taskT2OpinionChooseWhereToWork: SeedWritingTask = {
  slug: "wrt-t2-opinion-choose-where-to-work",
  title: "Choosing where to work",
  task: 2,
  category: "OPINION",
  topic: "Work",
  difficulty: "MEDIUM",
  estimatedBand: "6.0-7.0",

  promptText:
    "Companies should allow employees to decide for themselves where they work, rather than requiring them to come to an office. To what extent do you agree or disagree?",
  instruction:
    "Give reasons for your answer and include any relevant examples from your own knowledge or experience.",
  minimumWords: 250,
  recommendedMinutes: 40,

  requirements: [
    "Nêu rõ bạn đồng ý hay không đồng ý, và đồng ý tới mức nào — hoàn toàn, phần lớn, hay chỉ trong một số điều kiện.",
    "Giữ đúng quan điểm đó từ mở bài tới kết bài. Nếu bạn 'đồng ý một phần', phải nói rõ phần nào đồng ý, phần nào không.",
    "Đề nói về quyền *tự quyết định* của nhân viên, không chỉ về làm việc tại nhà. Đừng trượt sang đề khác.",
  ],
  outline: [
    "Mở bài: diễn đạt lại vấn đề bằng lời của bạn, rồi nêu quan điểm rõ ràng trong một câu.",
    "Thân bài 1: lý do đầu tiên ủng hộ quan điểm của bạn — giải thích tại sao, kèm một ví dụ cụ thể.",
    "Thân bài 2: lý do thứ hai, hoặc — nếu bạn chỉ đồng ý một phần — điều kiện / giới hạn của quan điểm đó.",
    "Kết bài: khẳng định lại quan điểm, không thêm ý mới.",
  ],
  keyIdeas: [
    "Người lớn có trách nhiệm với kết quả công việc của mình, nên cũng nên được quyết định môi trường làm việc hiệu quả nhất với họ.",
    "Một số công việc — chăm sóc khách hàng trực tiếp, sản xuất, phòng thí nghiệm — không thể làm từ xa; 'tự quyết' không áp dụng đồng đều.",
    "Làm việc cùng chỗ giúp người mới học nhanh hơn và xây dựng được sự tin cậy giữa đồng nghiệp — điều khó tái tạo qua màn hình.",
    "Sự linh hoạt có thể là lý do người giỏi chọn hoặc rời một công ty.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
