import type { SeedWritingTask } from "./types";

export const taskT2TwoPartTouristsOutnumberingResidents: SeedWritingTask = {
  slug: "wrt-t2-two-part-tourists-outnumbering-residents",
  title: "Tourists outnumbering local residents",
  task: 2,
  category: "TWO_PART",
  topic: "Tourism",
  difficulty: "HARD",
  estimatedBand: "6.5-7.5",

  promptText:
    "In some popular coastal towns, the number of visiting tourists each year is now many times greater than the number of people who actually live there. Why has this situation developed in certain places? Is this development mainly positive or mainly negative for the local community?",
  instruction:
    "Give reasons for your answer and include any relevant examples from your own knowledge or experience.",
  minimumWords: 250,
  recommendedMinutes: 40,

  requirements: [
    "Đề có hai câu hỏi riêng biệt: (1) tại sao tình trạng này xảy ra ở một số nơi, và (2) đây là xu hướng tích cực hay tiêu cực cho cộng đồng địa phương.",
    "Nên tách hai câu hỏi thành hai đoạn thân bài riêng, không gộp nguyên nhân và đánh giá tích cực/tiêu cực vào chung một đoạn mơ hồ.",
    "Câu hỏi thứ hai đòi hỏi một lập trường rõ ràng ('chủ yếu tích cực' hoặc 'chủ yếu tiêu cực'), không nên chỉ liệt kê cả hai mà không kết luận.",
    "Giữ đúng trọng tâm cộng đồng địa phương ở các thị trấn ven biển đông khách du lịch, không lan sang du lịch nói chung trên toàn quốc.",
  ],
  outline: [
    "Mở bài: diễn đạt lại hiện tượng khách du lịch đông hơn nhiều so với dân cư địa phương, nêu rằng bài sẽ trả lời cả hai câu hỏi.",
    "Thân bài 1 (nguyên nhân): mạng xã hội quảng bá hình ảnh đẹp khiến địa điểm nổi tiếng nhanh chóng, chuyến bay giá rẻ và đường xá thuận tiện hơn, chính quyền địa phương chủ động thu hút đầu tư du lịch.",
    "Thân bài 2 (đánh giá tích cực/tiêu cực): nêu lập trường — ví dụ chủ yếu tiêu cực vì giá nhà tăng cao đẩy người dân địa phương ra khỏi khu vực, nhưng vẫn công nhận lợi ích việc làm và thu nhập từ du lịch.",
    "Kết bài: tóm tắt nguyên nhân chính và nhắc lại lập trường tích cực/tiêu cực đã nêu.",
  ],
  keyIdeas: [
    "Hình ảnh lan truyền trên mạng xã hội có thể biến một thị trấn ít người biết đến thành điểm đến nổi tiếng chỉ trong vài năm.",
    "Giá thuê nhà và bất động sản tăng cao do nhu cầu cho khách du lịch thuê ngắn hạn có thể khiến người dân địa phương phải chuyển đi nơi khác.",
    "Du lịch mang lại việc làm và nguồn thu đáng kể cho ngân sách địa phương, đặc biệt ở những nơi ít ngành kinh tế khác.",
    "Cơ sở hạ tầng công cộng (nước sạch, giao thông, xử lý rác) có thể quá tải khi phải phục vụ lượng khách gấp nhiều lần dân số thường trú.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
