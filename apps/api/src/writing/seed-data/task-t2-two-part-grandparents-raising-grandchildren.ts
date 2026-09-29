import type { SeedWritingTask } from "./types";

export const taskT2TwoPartGrandparentsRaisingGrandchildren: SeedWritingTask = {
  slug: "wrt-t2-two-part-grandparents-raising-grandchildren",
  title: "Grandparents taking on a bigger role in raising children",
  task: 2,
  category: "TWO_PART",
  topic: "Family",
  difficulty: "EASY",
  estimatedBand: "5.5-6.5",

  promptText:
    "In many families today, grandparents spend a large part of each week looking after their grandchildren while the parents are at work. What are the reasons for this pattern? What effects might it have on the grandchildren themselves?",
  instruction:
    "Give reasons for your answer and include any relevant examples from your own knowledge or experience.",
  minimumWords: 250,
  recommendedMinutes: 40,

  requirements: [
    "Đề có hai câu hỏi riêng biệt: (1) lý do vì sao ông bà đảm nhận vai trò chăm sóc cháu nhiều hơn, và (2) tác động của điều này lên chính đứa trẻ.",
    "Cả hai câu hỏi phải được trả lời đầy đủ, tốt nhất mỗi câu một đoạn thân bài, không chỉ trả lời một câu rồi lướt qua câu kia.",
    "Câu hỏi thứ hai hỏi cụ thể về tác động lên 'đứa trẻ', không phải tác động lên ông bà hay cha mẹ — cần giữ đúng trọng tâm này.",
    "Có thể nêu cả tác động tích cực và tiêu cực ở câu hỏi thứ hai, miễn là liên quan trực tiếp đến đứa trẻ.",
  ],
  outline: [
    "Mở bài: diễn đạt lại hiện tượng ông bà chăm cháu ngày càng phổ biến, nêu rằng bài sẽ trả lời cả hai câu hỏi.",
    "Thân bài 1 (nguyên nhân): cả cha và mẹ đều đi làm toàn thời gian, chi phí thuê người trông trẻ hoặc gửi nhà trẻ cao, ông bà sống gần hoặc cùng nhà với con cái hơn ở một số nền văn hoá.",
    "Thân bài 2 (tác động lên đứa trẻ): mặt tích cực như được truyền lại giá trị gia đình, ngôn ngữ, truyền thống; mặt hạn chế như cách nuôi dạy của ông bà có thể khác biệt với quan điểm hiện đại của cha mẹ, gây thiếu nhất quán.",
    "Kết bài: tóm tắt ngắn gọn nguyên nhân chính và tác động nổi bật nhất lên đứa trẻ.",
  ],
  keyIdeas: [
    "Chi phí gửi trẻ ở nhà trẻ tư nhân tại nhiều thành phố lớn có thể chiếm một phần đáng kể thu nhập của cha mẹ trẻ.",
    "Trẻ được ông bà chăm sóc thường có cơ hội tiếp xúc nhiều hơn với tiếng địa phương, món ăn truyền thống và câu chuyện gia đình.",
    "Sự khác biệt về quan điểm kỷ luật giữa ông bà và cha mẹ đôi khi khiến đứa trẻ bối rối về những gì được phép và không được phép.",
    "Mối quan hệ gắn bó với ông bà từ nhỏ có thể giúp trẻ cảm thấy an toàn hơn về mặt cảm xúc.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
