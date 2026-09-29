import type { SeedWritingTask } from "./types";

export const taskT2AdvantageDisadvantageVerticalFarmingCities: SeedWritingTask =
  {
    slug: "wrt-t2-advantage-disadvantage-vertical-farming-cities",
    title: "Growing food in vertical farms inside cities",
    task: 2,
    category: "ADVANTAGE_DISADVANTAGE",
    variant: "OUTWEIGH",
    topic: "Environment",
    difficulty: "HARD",
    estimatedBand: "6.5-7.5",

    promptText:
      "Some cities are building tall, indoor 'vertical farms' that grow vegetables under artificial light instead of importing them from rural areas. Do the advantages of building vertical farms in cities outweigh the disadvantages?",
    instruction:
      "Give reasons for your answer and include any relevant examples from your own knowledge or experience.",
    minimumWords: 250,
    recommendedMinutes: 40,

    requirements: [
      "Đề bài dùng chữ 'outweigh', nên phải kết luận rõ ràng lợi ích hay bất lợi lớn hơn, tránh câu trả lời trung lập kiểu 'tuỳ trường hợp'.",
      "Cần bàn cả hai mặt trước: lợi ích môi trường/kinh tế và bất lợi về chi phí/năng lượng, rồi mới đưa ra phán quyết.",
      "Giữ đúng trọng tâm là nông trại thẳng đứng trong đô thị, không lạc sang nông nghiệp nói chung.",
      "Lập luận ở kết bài phải nhất quán với các luận điểm đã đưa ra ở thân bài, không mâu thuẫn.",
    ],
    outline: [
      "Mở bài: diễn đạt lại khái niệm nông trại thẳng đứng trong thành phố, nêu quan điểm về bên nào outweigh.",
      "Thân bài 1: lợi ích — giảm quãng đường vận chuyển thực phẩm, trồng được quanh năm không phụ thuộc thời tiết, tiết kiệm đất nông nghiệp ở nông thôn.",
      "Thân bài 2: bất lợi — chi phí xây dựng và điện năng cho đèn nhân tạo rất lớn, chỉ phù hợp một số loại rau nhất định, giá thành sản phẩm có thể cao hơn.",
      "Kết bài: cân nhắc lại và khẳng định kết luận đã nêu ở mở bài.",
    ],
    keyIdeas: [
      "Nông trại thẳng đứng có thể giảm đáng kể lượng khí thải từ xe tải chở rau quả đường dài.",
      "Chi phí điện cho đèn LED và hệ thống điều hoà không khí có thể khiến giá rau đắt hơn so với trồng ngoài trời.",
      "Mô hình này phù hợp hơn với các loại rau lá ngắn ngày, khó áp dụng cho cây trồng lấy hạt hoặc cây ăn quả lâu năm.",
      "Việc trồng rau ngay trong thành phố giúp người dân tiếp cận thực phẩm tươi nhanh hơn, đặc biệt khi có gián đoạn chuỗi cung ứng.",
    ],

    origin: "ORIGINAL",
    author: "IELTS Water project (WRT-02)",
  };
