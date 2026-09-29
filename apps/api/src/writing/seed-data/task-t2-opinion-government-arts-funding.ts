import type { SeedWritingTask } from "./types";

export const taskT2OpinionGovernmentArtsFunding: SeedWritingTask = {
  slug: "wrt-t2-opinion-government-arts-funding",
  title: "Government funding for the arts",
  task: 2,
  category: "OPINION",
  topic: "Government",
  difficulty: "EASY",
  estimatedBand: "5.5-6.5",

  promptText:
    "Governments should spend public money on supporting art and culture rather than using it only for practical needs such as healthcare and transport. To what extent do you agree or disagree?",
  instruction:
    "Give reasons for your answer and include any relevant examples from your own knowledge or experience.",
  minimumWords: 250,
  recommendedMinutes: 40,

  requirements: [
    "Nêu rõ mức độ đồng ý: chính phủ có nên chi ngân sách công cho nghệ thuật/văn hoá hay nên ưu tiên hoàn toàn cho nhu cầu thiết yếu.",
    "Giữ quan điểm nhất quán — nếu bạn nói 'cả hai đều cần' thì phải nêu rõ ưu tiên nghiêng về bên nào, không lấp lửng.",
    "So sánh phải cụ thể (nghệ thuật vs. y tế/giao thông), không chuyển sang bàn chung chung về 'chi tiêu chính phủ'.",
  ],
  outline: [
    "Mở bài: nêu lại hai lựa chọn chi tiêu ngân sách, rồi khẳng định quan điểm của bạn.",
    "Thân bài 1: giải thích tại sao nhu cầu bạn ưu tiên quan trọng hơn/quan trọng ngang bằng, kèm ví dụ thực tế.",
    "Thân bài 2: phản biện lại lý do phổ biến của phía đối lập, cho thấy vì sao nó không đủ thuyết phục.",
    "Kết bài: tóm lại lập trường, không đưa ý mới.",
  ],
  keyIdeas: [
    "Y tế và giao thông ảnh hưởng trực tiếp đến an toàn và chất lượng sống hàng ngày của toàn dân.",
    "Nghệ thuật/văn hoá góp phần vào bản sắc dân tộc, du lịch, và sức khoẻ tinh thần — lợi ích gián tiếp nhưng lâu dài.",
    "Ngân sách công luôn có giới hạn, nên câu hỏi thực chất là thứ tự ưu tiên, không phải 'có nên chi cho nghệ thuật hay không'.",
    "Một số nước để khu vực tư nhân/tài trợ tài trợ nghệ thuật, giảm gánh nặng cho ngân sách công.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
