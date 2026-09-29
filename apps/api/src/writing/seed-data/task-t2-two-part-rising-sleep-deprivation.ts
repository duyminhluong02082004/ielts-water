import type { SeedWritingTask } from "./types";

export const taskT2TwoPartRisingSleepDeprivation: SeedWritingTask = {
  slug: "wrt-t2-two-part-rising-sleep-deprivation",
  title: "Rising sleep deprivation among adults",
  task: 2,
  category: "TWO_PART",
  topic: "Health",
  difficulty: "MEDIUM",
  estimatedBand: "6.0-7.0",

  promptText:
    "Surveys in several countries show that adults today sleep noticeably fewer hours per night than adults did a generation ago. What do you think are the main causes of this trend? What measures could individuals and employers take to reverse it?",
  instruction:
    "Give reasons for your answer and include any relevant examples from your own knowledge or experience.",
  minimumWords: 250,
  recommendedMinutes: 40,

  requirements: [
    "Đề có hai câu hỏi riêng biệt: (1) nguyên nhân của tình trạng thiếu ngủ, và (2) biện pháp mà cá nhân và người sử dụng lao động có thể thực hiện.",
    "Nên trả lời hai câu hỏi trong hai đoạn thân bài tách biệt, tránh trộn nguyên nhân và giải pháp lẫn lộn trong cùng một đoạn.",
    "Câu hỏi thứ hai nhắc tới cả 'cá nhân' và 'người sử dụng lao động' — nên đề cập biện pháp cho cả hai phía, không chỉ một bên.",
    "Không được biến bài thành một bài chỉ nói về nguyên nhân, hoặc chỉ nói về giải pháp — cả hai đều phải có mặt.",
  ],
  outline: [
    "Mở bài: diễn đạt lại thực trạng người trưởng thành ngủ ít hơn, nêu rằng bài sẽ bàn cả nguyên nhân và giải pháp.",
    "Thân bài 1 (nguyên nhân): thời gian sử dụng màn hình vào buổi tối tăng, áp lực công việc và deadline, thói quen làm việc ngoài giờ do email/tin nhắn công việc.",
    "Thân bài 2 (giải pháp): cá nhân đặt giới hạn dùng thiết bị điện tử trước khi ngủ; công ty quy định không gửi email công việc ngoài giờ, khuyến khích giờ làm linh hoạt.",
    "Kết bài: tóm tắt ngắn gọn nguyên nhân chính và biện pháp khả thi nhất đã nêu.",
  ],
  keyIdeas: [
    "Ánh sáng xanh từ điện thoại và máy tính vào buổi tối được cho là làm rối loạn nhịp sinh học tự nhiên.",
    "Văn hoá công sở coi việc trả lời tin nhắn ngoài giờ là 'chăm chỉ' vô tình khuyến khích nhân viên thức khuya.",
    "Một số công ty đã thử nghiệm chính sách 'không email sau 8 giờ tối' để bảo vệ giờ nghỉ ngơi của nhân viên.",
    "Giáo dục sức khoẻ về giấc ngủ trong trường học và nơi làm việc vẫn còn hạn chế so với mức độ nghiêm trọng của vấn đề.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
