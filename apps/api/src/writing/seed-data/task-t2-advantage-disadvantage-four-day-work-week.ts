import type { SeedWritingTask } from "./types";

export const taskT2AdvantageDisadvantageFourDayWorkWeek: SeedWritingTask = {
  slug: "wrt-t2-advantage-disadvantage-four-day-work-week",
  title: "Companies moving to a four-day working week",
  task: 2,
  category: "ADVANTAGE_DISADVANTAGE",
  variant: "BOTH",
  topic: "Work",
  difficulty: "MEDIUM",
  estimatedBand: "6.0-7.0",

  promptText:
    "Some companies are now allowing their employees to work only four days a week instead of five, for the same pay. What are the advantages and disadvantages of this change for both workers and employers?",
  instruction:
    "Give reasons for your answer and include any relevant examples from your own knowledge or experience.",
  minimumWords: 250,
  recommendedMinutes: 40,

  requirements: [
    "Đề bài KHÔNG dùng chữ 'outweigh', chỉ hỏi trung lập về lợi ích và bất lợi — vì vậy không cần và không nên đưa ra một kết luận kiểu 'bên nào lớn hơn'.",
    "Trình bày cân đối cả hai mặt: lợi ích và bất lợi nên có dung lượng tương đương nhau trong bài.",
    "Đề nhắc tới cả người lao động lẫn người sử dụng lao động — nên đề cập góc nhìn của cả hai phía, không chỉ một bên.",
    "Kết bài chỉ cần tóm tắt lại hai mặt đã nêu, không cần tuyên bố phe nào thắng.",
  ],
  outline: [
    "Mở bài: diễn đạt lại xu hướng tuần làm việc 4 ngày, nêu rằng bài sẽ xem xét cả lợi ích và bất lợi.",
    "Thân bài 1: lợi ích — người lao động có nhiều thời gian nghỉ ngơi/gia đình hơn, tinh thần làm việc tốt hơn; doanh nghiệp có thể giảm chi phí vận hành văn phòng.",
    "Thân bài 2: bất lợi — khối lượng công việc có thể bị dồn ép trong 4 ngày gây áp lực; một số ngành như dịch vụ khách hàng khó sắp xếp lịch liên tục 5 ngày.",
    "Kết bài: tóm tắt lại hai mặt đã trình bày, không thêm phán quyết bên nào hơn.",
  ],
  keyIdeas: [
    "Ít ngày làm hơn có thể giúp giảm tình trạng kiệt sức (burnout) và nghỉ ốm dài hạn.",
    "Với cùng khối lượng công việc dồn vào 4 ngày, một số nhân viên có thể cảm thấy mỗi ngày làm việc căng thẳng hơn.",
    "Doanh nghiệp phục vụ khách hàng liên tục trong tuần cần bố trí ca kíp phức tạp hơn để duy trì dịch vụ đủ 7 ngày.",
    "Tuần làm việc ngắn hơn có thể là lợi thế cạnh tranh giúp công ty thu hút nhân tài.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
