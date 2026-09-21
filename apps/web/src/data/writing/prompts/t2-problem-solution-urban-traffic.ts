import type { WritingTask2Prompt } from "../../../types/writing.types";
import { ORIGINAL_PROVENANCE, ORIGINAL_SOURCE, task2Body } from "./shared";

export const t2ProblemSolutionUrbanTraffic: WritingTask2Prompt = {
  id: "wrt-t2-problem-solution-urban-traffic",
  title: "Traffic congestion in large cities",
  examType: "IELTS",
  skill: "WRITING",
  task: 2,
  category: "PROBLEM_SOLUTION",
  status: "PUBLISHED",
  topic: "Cities",
  difficulty: "Band 6.0-7.0",
  source: ORIGINAL_SOURCE,
  provenance: ORIGINAL_PROVENANCE,

  prompt: task2Body(
    "In many large cities, traffic congestion is becoming worse every year. What are the main causes of this problem, and what measures could be taken to reduce it?",
  ),

  guidance: {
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
  },
};
