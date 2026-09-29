import type { SeedWritingTask } from "./types";

// Ported from apps/web/src/data/writing/prompts/t2-discussion-purpose-of-university.ts
// (WRT-02) — same content, same provenance, migrated into the DB seed shape,
// not rewritten.
export const taskT2DiscussionPurposeOfUniversity: SeedWritingTask = {
  slug: "wrt-t2-discussion-purpose-of-university",
  title: "The purpose of university",
  task: 2,
  category: "DISCUSSION",
  topic: "Education",
  difficulty: "MEDIUM",
  estimatedBand: "6.0-7.0",

  promptText:
    "Some people believe that the main purpose of a university education is to prepare students for employment. Others think that universities should focus on developing knowledge and independent thinking, regardless of whether this leads to a job. Discuss both these views and give your own opinion.",
  instruction:
    "Give reasons for your answer and include any relevant examples from your own knowledge or experience.",
  minimumWords: 250,
  recommendedMinutes: 40,

  requirements: [
    "Trình bày quan điểm thứ nhất — đại học là để chuẩn bị cho việc làm — một cách công bằng, kể cả khi bạn không đồng ý.",
    "Trình bày quan điểm thứ hai — đại học là để phát triển tri thức và tư duy — cũng công bằng như vậy.",
    "Nêu ý kiến riêng của bạn. Đây là vế thứ ba, và là vế hay bị bỏ quên nhất. 'Discuss both views' có ba việc, không phải hai.",
  ],
  outline: [
    "Mở bài: diễn đạt lại hai quan điểm, rồi cho biết bạn nghiêng về bên nào (hoặc cả hai, với điều kiện gì).",
    "Thân bài 1: quan điểm thứ nhất — tại sao người ta nghĩ vậy, kèm một ví dụ.",
    "Thân bài 2: quan điểm thứ hai — tại sao người ta nghĩ vậy, kèm một ví dụ.",
    "Thân bài 3 (hoặc gộp vào kết bài nếu ngắn): ý kiến của bạn và lý do — có thể là một trong hai, hoặc một cách dung hoà có lập luận.",
    "Kết bài: tóm lại vị trí của bạn.",
  ],
  keyIdeas: [
    "Sinh viên và gia đình đầu tư nhiều tiền và thời gian; kỳ vọng có việc làm sau khi ra trường là hợp lý.",
    "Nhiều nghề nghiệp của tương lai chưa tồn tại; kỹ năng tư duy độc lập bền hơn kỹ năng cho một công việc cụ thể.",
    "Hai mục tiêu không nhất thiết đối lập: nhà tuyển dụng thường tìm chính khả năng tư duy mà quan điểm thứ hai đề cao.",
    "Câu trả lời có thể khác nhau tuỳ ngành — y khoa, kỹ thuật so với triết học, lịch sử.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
