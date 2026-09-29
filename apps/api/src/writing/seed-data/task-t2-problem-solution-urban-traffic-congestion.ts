import type { SeedWritingTask } from "./types";

export const taskT2ProblemSolutionUrbanTrafficCongestion: SeedWritingTask = {
  slug: "wrt-t2-problem-solution-urban-traffic-congestion",
  title: "Traffic congestion in growing cities",
  task: 2,
  category: "PROBLEM_SOLUTION",
  topic: "Environment",
  difficulty: "HARD",
  estimatedBand: "6.5-7.5",

  promptText:
    "As cities continue to grow, traffic congestion during rush hours has become a serious problem in many urban areas. What problems does this situation cause, and what solutions can you suggest?",
  instruction:
    "Give reasons for your answer and include any relevant examples from your own knowledge or experience.",
  minimumWords: 250,
  recommendedMinutes: 40,

  requirements: [
    "Bài cần trình bày cả hậu quả của tắc nghẽn giao thông đô thị VÀ giải pháp cụ thể — không chỉ mô tả tình trạng tắc đường.",
    "Hậu quả nên đi xa hơn 'mất thời gian' — cân nhắc cả ô nhiễm không khí, ảnh hưởng sức khoẻ, thiệt hại kinh tế.",
    "Giải pháp nên đa dạng (không chỉ 'xây thêm đường') và nên liên hệ trực tiếp tới hậu quả đã nêu.",
  ],
  outline: [
    "Mở bài: diễn giải lại tình trạng tắc nghẽn giao thông ở các đô thị đang phát triển, nêu sẽ bàn hậu quả và giải pháp.",
    "Thân bài 1 (vấn đề): nêu hậu quả cụ thể (ô nhiễm không khí, thiệt hại kinh tế do mất giờ làm việc, căng thẳng tâm lý), có ví dụ.",
    "Thân bài 2 (giải pháp): đề xuất giải pháp tương ứng (phát triển giao thông công cộng, thu phí giờ cao điểm, khuyến khích làm việc linh hoạt giờ giấc).",
    "Kết bài: tóm tắt vấn đề cốt lõi và giải pháp bạn cho là hiệu quả nhất.",
  ],
  keyIdeas: [
    "Tắc đường kéo dài làm tăng khí thải phương tiện, góp phần vào ô nhiễm không khí đô thị.",
    "Thời gian mất vì kẹt xe làm giảm năng suất lao động và gây căng thẳng tâm lý cho người tham gia giao thông.",
    "Đầu tư mạnh vào giao thông công cộng (xe buýt nhanh, tàu điện) có thể giảm số lượng xe cá nhân lưu thông.",
    "Thu phí vào giờ cao điểm hoặc khuyến khích giờ làm việc linh hoạt/làm từ xa cũng giúp giãn mật độ giao thông.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
