import type { SeedWritingTask } from "./types";

export const taskT2AdvantageDisadvantageOnlineGroceryShopping: SeedWritingTask =
  {
    slug: "wrt-t2-advantage-disadvantage-online-grocery-shopping",
    title: "Buying groceries online instead of in person",
    task: 2,
    category: "ADVANTAGE_DISADVANTAGE",
    variant: "OUTWEIGH",
    topic: "Technology",
    difficulty: "MEDIUM",
    estimatedBand: "6.0-7.0",

    promptText:
      "An increasing number of people now buy their groceries through phone apps and websites instead of visiting a physical supermarket. Do the advantages of this trend outweigh the disadvantages?",
    instruction:
      "Give reasons for your answer and include any relevant examples from your own knowledge or experience.",
    minimumWords: 250,
    recommendedMinutes: 40,

    requirements: [
      "Đề bài dùng chữ 'outweigh', nên bài viết phải đưa ra một kết luận rõ ràng: lợi ích lớn hơn hay bất lợi lớn hơn — không được lửng lơ.",
      "Vẫn phải trình bày cả hai mặt (lợi và hại) trước khi đưa ra phán quyết, không được bỏ qua một phía.",
      "Giữ đúng chủ đề mua thực phẩm/hàng tạp hoá trực tuyến, không lan man sang mua sắm trực tuyến nói chung.",
      "Kết bài phải nhắc lại rõ ràng bên nào 'nặng ký' hơn, khớp với lập luận đã nêu ở thân bài.",
    ],
    outline: [
      "Mở bài: diễn đạt lại xu hướng mua thực phẩm online, nêu ngay quan điểm về bên nào outweigh.",
      "Thân bài 1: các lợi ích cụ thể — tiết kiệm thời gian, so sánh giá dễ dàng, phù hợp người bận rộn hoặc khó di chuyển.",
      "Thân bài 2: các bất lợi — không kiểm tra được độ tươi của thực phẩm, phí giao hàng, nguy cơ giao sai/thiếu hàng, mất cơ hội tương tác trực tiếp.",
      "Kết bài: cân lại hai phía và khẳng định lại kết luận đã nêu ở mở bài, không thêm ý mới.",
    ],
    keyIdeas: [
      "Mua online tiết kiệm thời gian đáng kể cho người đi làm toàn thời gian hoặc có con nhỏ.",
      "Việc không thể tự chọn từng quả táo, bó rau khiến chất lượng nhận được đôi khi không như mong đợi.",
      "Ứng dụng ghi nhớ lịch sử mua hàng giúp việc mua lại các mặt hàng quen thuộc nhanh hơn nhiều.",
      "Người lớn tuổi hoặc ít quen công nghệ có thể gặp khó khăn khi thao tác trên ứng dụng.",
    ],

    origin: "ORIGINAL",
    author: "IELTS Water project (WRT-02)",
  };
