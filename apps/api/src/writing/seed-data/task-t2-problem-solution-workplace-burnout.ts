import type { SeedWritingTask } from "./types";

export const taskT2ProblemSolutionWorkplaceBurnout: SeedWritingTask = {
  slug: "wrt-t2-problem-solution-workplace-burnout",
  title: "Burnout among young employees",
  task: 2,
  category: "PROBLEM_SOLUTION",
  topic: "Work",
  difficulty: "MEDIUM",
  estimatedBand: "6.0-7.0",

  promptText:
    "An increasing number of young employees report feeling exhausted and losing motivation at work within just a few years of starting their careers. What problems does this trend cause, and what solutions can you suggest?",
  instruction:
    "Give reasons for your answer and include any relevant examples from your own knowledge or experience.",
  minimumWords: 250,
  recommendedMinutes: 40,

  requirements: [
    "Bài phải có CẢ hai phần: nêu vấn đề (tác hại của tình trạng kiệt sức) VÀ đề xuất giải pháp — thiếu một phần là lạc đề.",
    "Không dừng ở việc chỉ mô tả nguyên nhân tại sao nhân viên trẻ kiệt sức; đề hỏi *hậu quả* (problems), không phải nguyên nhân.",
    "Giải pháp đề xuất phải tương ứng với vấn đề đã nêu ở thân bài trước, không đưa giải pháp không liên quan.",
  ],
  outline: [
    "Mở bài: diễn giải lại hiện tượng nhân viên trẻ kiệt sức sớm, nêu sẽ bàn về hậu quả và giải pháp.",
    "Thân bài 1 (vấn đề): nêu 1-2 hậu quả cụ thể (năng suất giảm, nghỉ việc nhiều, ảnh hưởng sức khoẻ tinh thần), có ví dụ.",
    "Thân bài 2 (giải pháp): đề xuất giải pháp tương ứng với từng hậu quả đã nêu (VD: chính sách công ty, thay đổi văn hoá làm việc).",
    "Kết bài: tóm tắt ngắn gọn vấn đề chính và giải pháp khả thi nhất.",
  ],
  keyIdeas: [
    "Kiệt sức khiến năng suất và chất lượng công việc giảm, gây thiệt hại cho cả nhân viên và doanh nghiệp.",
    "Tỷ lệ nghỉ việc cao ở người trẻ làm doanh nghiệp tốn chi phí tuyển dụng và đào tạo lại liên tục.",
    "Công ty có thể áp dụng giới hạn giờ làm thêm hoặc chính sách 'quyền được ngắt kết nối' ngoài giờ.",
    "Đào tạo kỹ năng quản lý thời gian và trao quyền tự chủ hơn trong công việc có thể giảm cảm giác quá tải.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
