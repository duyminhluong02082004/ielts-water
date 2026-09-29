import type { SeedWritingTask } from "./types";

// Ported from apps/web/src/data/writing/prompts/t2-problem-solution-urban-traffic.ts
// (WRT-02) — same content, same provenance, migrated into the DB seed shape,
// not rewritten.
export const taskT2ProblemSolutionUrbanTraffic: SeedWritingTask = {
  slug: "wrt-t2-problem-solution-urban-traffic",
  title: "Traffic congestion in large cities",
  task: 2,
  category: "PROBLEM_SOLUTION",
  topic: "Cities",
  difficulty: "MEDIUM",
  estimatedBand: "6.0-7.0",

  promptText:
    "In many large cities, traffic congestion is becoming worse every year. What are the main causes of this problem, and what measures could be taken to reduce it?",
  instruction:
    "Give reasons for your answer and include any relevant examples from your own knowledge or experience.",
  minimumWords: 250,
  recommendedMinutes: 40,

  requirements: [
    "Nêu nguyên nhân — ít nhất hai nguyên nhân rõ ràng, có giải thích, không chỉ liệt kê.",
    "Nêu giải pháp — và mỗi giải pháp phải *khớp* với một nguyên nhân bạn đã nêu. Giải pháp không liên quan tới nguyên nhân nào là dấu hiệu của bài lạc đề.",
    "Đề không hỏi ý kiến của bạn về việc kẹt xe tốt hay xấu. Đừng dành đoạn cho chuyện đó.",
  ],
  outline: [
    "Mở bài: diễn đạt lại vấn đề, nói rõ bài sẽ bàn nguyên nhân và giải pháp.",
    "Thân bài 1: hai nguyên nhân chính — mỗi nguyên nhân giải thích cơ chế tại sao nó gây kẹt xe.",
    "Thân bài 2: các giải pháp, mỗi giải pháp gắn rõ với nguyên nhân tương ứng ở đoạn trên.",
    "Kết bài: tóm lại, có thể nêu giải pháp nào bạn cho là hiệu quả nhất.",
  ],
  keyIdeas: [
    "Nguyên nhân: số xe cá nhân tăng nhanh hơn khả năng mở rộng đường; giao thông công cộng không đủ tiện để cạnh tranh với xe riêng; giờ làm việc dồn vào cùng khung giờ.",
    "Giải pháp gắn với từng nguyên nhân: thu phí vào trung tâm giờ cao điểm; đầu tư vào xe buýt / tàu điện có làn riêng và tần suất cao; khuyến khích giờ làm linh hoạt và làm việc từ xa.",
    "Một giải pháp có thể có tác dụng phụ — thu phí ảnh hưởng người thu nhập thấp — bài tốt có nhắc tới điều này.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
