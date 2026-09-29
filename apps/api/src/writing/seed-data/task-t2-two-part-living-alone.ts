import type { SeedWritingTask } from "./types";

// Ported from apps/web/src/data/writing/prompts/t2-two-part-living-alone.ts
// (WRT-02) — same content, same provenance, migrated into the DB seed shape,
// not rewritten.
export const taskT2TwoPartLivingAlone: SeedWritingTask = {
  slug: "wrt-t2-two-part-living-alone",
  title: "More people living alone",
  task: 2,
  category: "TWO_PART",
  topic: "Society",
  difficulty: "MEDIUM",
  estimatedBand: "6.0-7.0",

  promptText:
    "In many countries, more people than ever before are choosing to live alone rather than with family or in shared accommodation. Why is this happening? Is this a positive or negative development?",
  instruction:
    "Give reasons for your answer and include any relevant examples from your own knowledge or experience.",
  minimumWords: 250,
  recommendedMinutes: 40,

  requirements: [
    "Câu hỏi 1: Tại sao điều này đang xảy ra? — nêu nguyên nhân, ít nhất hai.",
    "Câu hỏi 2: Đây là xu hướng tích cực hay tiêu cực? — bạn phải trả lời rõ, và có thể là 'chủ yếu tích cực' hoặc 'tuỳ trường hợp', miễn là nói rõ.",
    "Hai câu hỏi phải được trả lời *riêng biệt và nhìn thấy được*. Bỏ sót một câu là lỗi Task Response phổ biến nhất ở dạng đề này.",
  ],
  outline: [
    "Mở bài: diễn đạt lại xu hướng, nói rõ bài sẽ trả lời cả hai câu hỏi và cho biết trước đánh giá của bạn.",
    "Thân bài 1: trả lời câu hỏi 1 — các nguyên nhân, mỗi nguyên nhân có giải thích.",
    "Thân bài 2: trả lời câu hỏi 2 — đánh giá tích cực / tiêu cực, kèm lý do và ví dụ.",
    "Kết bài: tóm tắt cả hai câu trả lời trong một hoặc hai câu.",
  ],
  keyIdeas: [
    "Nguyên nhân: kết hôn muộn hơn hoặc không kết hôn; thu nhập cho phép sống riêng; công việc ở thành phố xa gia đình; giá trị cá nhân về tự do và riêng tư.",
    "Tích cực: tự lập, tự quyết định nhịp sống, ít xung đột trong nhà.",
    "Tiêu cực: cô đơn, đặc biệt với người già; chi phí nhà ở cao hơn khi không chia sẻ; ít hỗ trợ khi ốm đau.",
    "Bài mạnh khi đánh giá phân biệt được: tích cực với người trẻ có việc làm, tiêu cực hơn với người lớn tuổi.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
