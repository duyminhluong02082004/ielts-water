import type { SeedWritingTask } from "./types";

export const taskT2ProblemSolutionYoungAdultsHousingCost: SeedWritingTask = {
  slug: "wrt-t2-problem-solution-young-adults-housing-cost",
  title: "Rising housing costs and young adults living with parents",
  task: 2,
  category: "PROBLEM_SOLUTION",
  topic: "Society",
  difficulty: "HARD",
  estimatedBand: "6.5-7.5",

  promptText:
    "In many major cities, housing has become so expensive that increasing numbers of young adults are choosing to continue living with their parents well into their late twenties and thirties. What problems does this situation cause, and what solutions can you suggest?",
  instruction:
    "Give reasons for your answer and include any relevant examples from your own knowledge or experience.",
  minimumWords: 250,
  recommendedMinutes: 40,

  requirements: [
    "Bài phải đề cập cả hậu quả của việc người trẻ ở lại nhà bố mẹ lâu dài VÀ giải pháp cho vấn đề chi phí nhà ở — thiếu phần nào cũng bị coi là chưa trả lời đủ đề.",
    "Không sa vào việc mô tả nguyên nhân giá nhà tăng (đó không phải câu hỏi); tập trung vào hậu quả và giải pháp.",
    "Giải pháp nên nhắm vào gốc rễ (khả năng chi trả nhà ở), không chỉ là lời khuyên chung chung như 'người trẻ nên tiết kiệm hơn'.",
  ],
  outline: [
    "Mở bài: diễn giải lại hiện tượng người trẻ ở lại nhà bố mẹ lâu hơn do giá nhà cao, nêu sẽ bàn hậu quả và giải pháp.",
    "Thân bài 1 (vấn đề): nêu hậu quả cụ thể (chậm trưởng thành về tài chính, áp lực tâm lý, giảm tỷ lệ kết hôn/sinh con), có ví dụ.",
    "Thân bài 2 (giải pháp): đề xuất giải pháp cấp chính sách (nhà ở giá rẻ, hỗ trợ vay mua nhà lần đầu) tương ứng với hậu quả.",
    "Kết bài: tóm tắt vấn đề cốt lõi và giải pháp bạn cho là hiệu quả nhất.",
  ],
  keyIdeas: [
    "Sống lâu cùng bố mẹ có thể làm chậm quá trình người trẻ học cách tự lập tài chính và quản lý cuộc sống riêng.",
    "Áp lực không thể ra ở riêng dù đã đi làm có thể ảnh hưởng đến sự tự tin và các quyết định lớn như kết hôn, sinh con.",
    "Chính phủ có thể tăng nguồn cung nhà ở giá phải chăng hoặc trợ cấp vay mua nhà lần đầu cho người trẻ.",
    "Khuyến khích mô hình ở ghép hoặc nhà cho thuê dài hạn với giá hợp lý cũng là một hướng giảm áp lực trước mắt.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
