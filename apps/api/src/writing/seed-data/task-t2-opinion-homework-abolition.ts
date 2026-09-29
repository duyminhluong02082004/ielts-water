import type { SeedWritingTask } from "./types";

export const taskT2OpinionHomeworkAbolition: SeedWritingTask = {
  slug: "wrt-t2-opinion-homework-abolition",
  title: "Homework in primary school",
  task: 2,
  category: "OPINION",
  topic: "Education",
  difficulty: "MEDIUM",
  estimatedBand: "6.0-7.0",

  promptText:
    "Primary school children should not be given homework, and their free time after school should be left for play and rest. To what extent do you agree or disagree?",
  instruction:
    "Give reasons for your answer and include any relevant examples from your own knowledge or experience.",
  minimumWords: 250,
  recommendedMinutes: 40,

  requirements: [
    "Nêu rõ bạn đồng ý hay không với việc bỏ hoàn toàn bài tập về nhà ở bậc tiểu học.",
    "Đề nói riêng về học sinh *tiểu học* — đừng chuyển sang bàn về học sinh cấp 2/3 hay đại học.",
    "Nếu bạn nghĩ nên có 'một ít' bài tập, phải nói rõ giới hạn đó là gì, không được mơ hồ.",
  ],
  outline: [
    "Mở bài: diễn giải lại tranh luận giữa bài tập về nhà và thời gian vui chơi/nghỉ ngơi, nêu quan điểm.",
    "Thân bài 1: lý do chính ủng hộ lập trường của bạn, kèm ví dụ (VD: tác động đến sức khoẻ tinh thần, hoặc tác động đến việc củng cố kiến thức).",
    "Thân bài 2: lý do thứ hai hoặc điều kiện đi kèm (VD: bài tập nhẹ vẫn có ích nếu không quá tải).",
    "Kết bài: khẳng định lại quan điểm.",
  ],
  keyIdeas: [
    "Trẻ tiểu học cần thời gian vui chơi để phát triển kỹ năng xã hội và thể chất, không chỉ kiến thức sách vở.",
    "Một lượng bài tập vừa phải có thể giúp trẻ hình thành thói quen tự học và củng cố bài trên lớp.",
    "Áp lực bài tập quá sớm có thể khiến trẻ sợ học, ảnh hưởng lâu dài đến động lực học tập.",
    "Trách nhiệm ôn tập có thể chuyển sang hoạt động ở lớp thay vì giao về nhà.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
