import type { SeedWritingTask } from "./types";

export const taskT2DiscussionPlasticPackaging: SeedWritingTask = {
  slug: "wrt-t2-discussion-plastic-packaging",
  title: "Reducing plastic packaging",
  task: 2,
  category: "DISCUSSION",
  topic: "Environment",
  difficulty: "MEDIUM",
  estimatedBand: "6.0-7.0",

  promptText:
    "Some people think the best way to reduce plastic pollution is for governments to ban single-use plastic packaging completely. Others think it is better to invest in improving recycling systems instead. Discuss both these views and give your own opinion.",
  instruction:
    "Give reasons for your answer and include any relevant examples from your own knowledge or experience.",
  minimumWords: 250,
  recommendedMinutes: 40,

  requirements: [
    "Trình bày đầy đủ cả hai giải pháp — cấm hoàn toàn nhựa dùng một lần, và đầu tư cải thiện tái chế — trước khi kết luận.",
    "Không được chỉ mô tả vấn đề ô nhiễm nhựa chung chung mà quên so sánh trực tiếp hai giải pháp được nêu trong đề.",
    "Ý kiến cá nhân cần chọn rõ nghiêng về giải pháp nào, hoặc giải thích rõ vì sao cần kết hợp cả hai.",
  ],
  outline: [
    "Mở bài: diễn giải lại hai giải pháp được đề xuất cho vấn đề ô nhiễm nhựa.",
    "Thân bài 1: lý lẽ ủng hộ việc cấm hoàn toàn nhựa dùng một lần (giảm ngay lượng rác thải, buộc doanh nghiệp đổi mới).",
    "Thân bài 2: lý lẽ ủng hộ đầu tư tái chế thay vì cấm (khả thi hơn về kinh tế, không gây xáo trộn thói quen tiêu dùng đột ngột).",
    "Kết bài: nêu quan điểm cá nhân, có thể chọn một giải pháp hoặc đề xuất kết hợp theo lộ trình.",
  ],
  keyIdeas: [
    "Cấm hoàn toàn tạo áp lực tức thời buộc doanh nghiệp và người tiêu dùng tìm giải pháp thay thế nhanh hơn.",
    "Lệnh cấm đột ngột có thể gây khó khăn cho doanh nghiệp nhỏ chưa có sản phẩm thay thế phù hợp.",
    "Đầu tư tái chế xử lý được cả lượng nhựa đã tồn tại, trong khi lệnh cấm chỉ ngăn nhựa mới phát sinh.",
    "Hệ thống tái chế hiệu quả đòi hỏi hạ tầng và ý thức phân loại rác của người dân — điều không phải nơi nào cũng có sẵn.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
