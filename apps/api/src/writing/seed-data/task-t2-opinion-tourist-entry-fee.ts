import type { SeedWritingTask } from "./types";

export const taskT2OpinionTouristEntryFee: SeedWritingTask = {
  slug: "wrt-t2-opinion-tourist-entry-fee",
  title: "Charging tourists to enter historic cities",
  task: 2,
  category: "OPINION",
  topic: "Tourism",
  difficulty: "HARD",
  estimatedBand: "6.5-7.5",

  promptText:
    "Historic cities that attract large numbers of visitors should charge tourists an entry fee to help protect their heritage sites. To what extent do you agree or disagree?",
  instruction:
    "Give reasons for your answer and include any relevant examples from your own knowledge or experience.",
  minimumWords: 250,
  recommendedMinutes: 40,

  requirements: [
    "Nêu rõ lập trường: có nên thu phí vào cửa với khách du lịch tại các thành phố di sản hay không, và giữ nguyên lập trường đó.",
    "Đề nói cụ thể về *phí vào cửa thành phố* để bảo tồn di sản — không lạc sang bàn chung về 'quá tải du lịch' mà không liên hệ tới giải pháp thu phí.",
    "Nếu đồng ý, nên đề cập ai được miễn/giảm (người dân địa phương) để lập luận chặt chẽ hơn.",
  ],
  outline: [
    "Mở bài: diễn giải lại đề xuất thu phí du khách để bảo tồn di sản, nêu quan điểm.",
    "Thân bài 1: lý do ủng hộ hoặc phản đối chính, kèm ví dụ cụ thể (VD: nguồn thu để trùng tu, hoặc rào cản tiếp cận văn hoá).",
    "Thân bài 2: lý do thứ hai hoặc điều kiện áp dụng (mức phí, đối tượng miễn trừ).",
    "Kết bài: khẳng định lại lập trường.",
  ],
  keyIdeas: [
    "Phí vào cửa có thể tạo nguồn thu ổn định để bảo trì, trùng tu các công trình di sản đang xuống cấp do quá tải.",
    "Thu phí có thể hạn chế người dân thu nhập thấp hoặc người dân địa phương tiếp cận chính di sản của mình.",
    "Có thể thiết kế phí phân biệt: miễn cho cư dân địa phương, thu phí du khách nước ngoài.",
    "Thu phí một mình không giải quyết được vấn đề quá tải nếu không đi kèm giới hạn số lượng khách.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
