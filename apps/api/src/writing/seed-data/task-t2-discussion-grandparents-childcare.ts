import type { SeedWritingTask } from "./types";

export const taskT2DiscussionGrandparentsChildcare: SeedWritingTask = {
  slug: "wrt-t2-discussion-grandparents-childcare",
  title: "Grandparents caring for children while parents work",
  task: 2,
  category: "DISCUSSION",
  topic: "Family",
  difficulty: "EASY",
  estimatedBand: "5.5-6.5",

  promptText:
    "In many families today, grandparents look after young children while both parents go to work. Some people think this arrangement is good for the family, while others think parents should find another way to care for their children. Discuss both these views and give your own opinion.",
  instruction:
    "Give reasons for your answer and include any relevant examples from your own knowledge or experience.",
  minimumWords: 250,
  recommendedMinutes: 40,

  requirements: [
    "Trình bày đầy đủ hai luồng ý kiến: (1) ông bà chăm cháu là tốt cho gia đình, (2) bố mẹ nên tìm cách khác — trước khi nêu ý kiến riêng.",
    "Không được bỏ qua khía cạnh 'một số người nghĩ nên tìm cách khác' chỉ vì bạn có xu hướng ủng hộ ông bà chăm cháu.",
    "Ý kiến cá nhân cuối bài cần cụ thể, không chỉ nói 'tuỳ hoàn cảnh mỗi gia đình' mà không giải thích thêm.",
  ],
  outline: [
    "Mở bài: diễn giải lại thực trạng ông bà chăm cháu và hai quan điểm trái chiều.",
    "Thân bài 1: trình bày lý do vì sao nhiều người thấy đây là sắp xếp tốt (gắn kết thế hệ, tin cậy, tiết kiệm chi phí).",
    "Thân bài 2: trình bày lý do phía còn lại nghĩ nên tìm cách khác (khác biệt cách nuôi dạy, sức khoẻ/tuổi tác ông bà, thiếu kỹ năng giáo dục hiện đại).",
    "Kết bài: nêu ý kiến cá nhân rõ ràng và lý do ngắn gọn.",
  ],
  keyIdeas: [
    "Ông bà chăm cháu giúp trẻ gắn kết với gia đình nhiều thế hệ và giảm áp lực tài chính so với thuê người trông trẻ.",
    "Khác biệt quan điểm nuôi dạy giữa các thế hệ có thể gây mâu thuẫn hoặc khiến trẻ nhận thông điệp không nhất quán.",
    "Tuổi tác và sức khoẻ của ông bà có thể là giới hạn thực tế, đặc biệt khi trẻ hiếu động.",
    "Trung tâm giữ trẻ chuyên nghiệp có thể cung cấp môi trường giáo dục sớm mà ông bà khó đáp ứng.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
