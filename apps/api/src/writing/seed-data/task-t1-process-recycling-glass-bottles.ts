import type { SeedWritingTask } from "./types";

export const taskT1ProcessRecyclingGlassBottles: SeedWritingTask = {
  slug: "wrt-t1-process-recycling-glass-bottles",
  title: "How glass bottles are recycled",
  task: 1,
  category: "PROCESS",
  topic: "Environment",
  difficulty: "MEDIUM",
  estimatedBand: "5.5-6.5",

  promptText:
    "The diagram below shows the process by which used glass bottles are collected and recycled into new glass products.",
  instruction:
    "Summarise the information by selecting and reporting the main features, and make comparisons where relevant.",
  minimumWords: 150,
  recommendedMinutes: 20,

  chart: {
    kind: "PROCESS",
    steps: [
      {
        label: "Collection",
        description:
          "Used glass bottles are collected from households and public recycling bins and transported to a recycling plant.",
      },
      {
        label: "Sorting",
        description:
          "The glass is sorted by colour and any contaminants, such as metal lids or plastic labels, are removed.",
      },
      {
        label: "Crushing",
        description: "The sorted glass is crushed into small fragments known as cullet.",
      },
      {
        label: "Melting",
        description: "The cullet is melted in a furnace at a temperature of around 1,500 degrees Celsius.",
      },
      {
        label: "Moulding",
        description: "The molten glass is poured into moulds and shaped into new bottles or jars.",
      },
      {
        label: "Cooling and distribution",
        description:
          "The new glass products are cooled slowly, checked for quality, and distributed to manufacturers for reuse.",
      },
    ],
  },

  requirements: [
    "Đây là quy trình (process), không phải số liệu — KHÔNG có số để trích dẫn, tập trung vào trình tự các bước.",
    "Dùng câu bị động (passive voice) xuyên suốt vì tác nhân thực hiện (nhà máy, công nhân) không quan trọng bằng bản thân quy trình: 'the glass is crushed', 'the cullet is melted'.",
    "Dùng từ nối trình tự: 'first', 'once... has been...', 'after that', 'next', 'finally' để nối các bước.",
    "Không cần overview kiểu số liệu — overview ở đây là tóm tắt số bước và điểm bắt đầu/kết thúc của quy trình.",
  ],
  outline: [
    "Đoạn 1: diễn đạt lại đề — sơ đồ mô tả quy trình tái chế chai thủy tinh gồm bao nhiêu bước.",
    "Đoạn 2: tổng quan — quy trình bắt đầu từ thu gom chai đã qua sử dụng và kết thúc bằng sản phẩm thủy tinh mới được phân phối lại.",
    "Đoạn 3: mô tả ba bước đầu — Collection, Sorting, Crushing.",
    "Đoạn 4: mô tả ba bước sau — Melting, Moulding, Cooling and distribution.",
  ],
  keyIdeas: [
    "Cấu trúc bị động phổ biến: 'is collected', 'is sorted', 'is crushed', 'is melted', 'is poured', 'is cooled'.",
    "Từ nối trình tự nên đa dạng, tránh lặp 'then' liên tục ở mọi câu.",
    "Có thể dùng cấu trúc 'once the glass has been crushed, it is melted...' để nối hai bước liền kề mượt hơn.",
  ],
  keyFeatures: [
    "Quy trình gồm 6 bước, bắt đầu bằng Collection và kết thúc bằng Cooling and distribution.",
    "Hai bước Sorting và Crushing đều là bước xử lý chuẩn bị trước khi nấu chảy.",
    "Melting là bước duy nhất có nhiệt độ cụ thể được nêu (khoảng 1.500 độ C).",
    "Sau khi được đúc khuôn (Moulding), sản phẩm phải qua kiểm tra chất lượng trước khi được phân phối cho nhà sản xuất.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
