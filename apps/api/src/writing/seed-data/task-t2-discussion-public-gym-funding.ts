import type { SeedWritingTask } from "./types";

export const taskT2DiscussionPublicGymFunding: SeedWritingTask = {
  slug: "wrt-t2-discussion-public-gym-funding",
  title: "Who should provide exercise facilities",
  task: 2,
  category: "DISCUSSION",
  topic: "Health",
  difficulty: "MEDIUM",
  estimatedBand: "6.0-7.0",

  promptText:
    "Some people believe that local governments should build and fund free public gyms and sports facilities so that everyone can exercise. Others believe that fitness facilities should be run by private businesses, and people who want to exercise should pay for it themselves. Discuss both these views and give your own opinion.",
  instruction:
    "Give reasons for your answer and include any relevant examples from your own knowledge or experience.",
  minimumWords: 250,
  recommendedMinutes: 40,

  requirements: [
    "Trình bày đầy đủ CẢ HAI quan điểm — chính phủ tài trợ miễn phí và tư nhân vận hành thu phí — trước khi nêu ý kiến riêng.",
    "Không được chỉ lập luận cho một phía và bỏ qua/lướt qua phía còn lại.",
    "Ý kiến riêng ở cuối bài phải rõ ràng, không chỉ lặp lại là 'cả hai đều có lý'.",
  ],
  outline: [
    "Mở bài: diễn giải lại hai quan điểm, không nêu ý kiến cá nhân ở đây.",
    "Thân bài 1: trình bày lý lẽ cho quan điểm chính phủ tài trợ miễn phí (VD: công bằng tiếp cận sức khoẻ).",
    "Thân bài 2: trình bày lý lẽ cho quan điểm tư nhân vận hành (VD: hiệu quả, chất lượng dịch vụ, gánh nặng ngân sách).",
    "Kết bài: nêu ý kiến cá nhân rõ ràng, có thể nghiêng về một bên hoặc đề xuất kết hợp, và giải thích ngắn gọn tại sao.",
  ],
  keyIdeas: [
    "Cơ sở thể thao công cộng miễn phí giúp người thu nhập thấp cũng có cơ hội rèn luyện sức khoẻ, giảm gánh nặng y tế lâu dài.",
    "Ngân sách nhà nước có hạn; xây và duy trì phòng gym công cộng có thể phải đánh đổi với các dịch vụ công khác.",
    "Phòng gym tư nhân thường đầu tư trang thiết bị tốt hơn và có động lực cải thiện chất lượng để giữ khách.",
    "Có thể kết hợp: chính phủ chỉ đầu tư cơ sở hạ tầng cơ bản (công viên, sân tập ngoài trời), còn dịch vụ cao cấp để tư nhân đảm nhiệm.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
