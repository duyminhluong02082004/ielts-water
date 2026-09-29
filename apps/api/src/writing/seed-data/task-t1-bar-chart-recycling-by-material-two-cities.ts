import type { SeedWritingTask } from "./types";

// Original prompt authored for WRT-02 — invented city names ("Greenford",
// "Rivermouth") and figures, not taken from any published dataset.
export const taskT1BarChartRecyclingByMaterialTwoCities: SeedWritingTask = {
  slug: "wrt-t1-bar-chart-recycling-by-material-two-cities",
  title: "Household waste recycled, by material, in two cities",
  task: 1,
  category: "BAR_CHART",
  topic: "Environment",
  difficulty: "EASY",
  estimatedBand: "5.0-6.0",

  promptText:
    "The chart below shows the percentage of household waste that was recycled, by material type, in two cities in 2022.",
  instruction:
    "Summarise the information by selecting and reporting the main features, and make comparisons where relevant.",
  minimumWords: 150,
  recommendedMinutes: 20,

  chart: {
    kind: "BAR_CHART",
    unit: "%",
    categoryAxisLabel: "Material type",
    valueAxisLabel: "Household waste recycled (%)",
    categories: ["Paper", "Glass", "Plastic", "Metal", "Food waste"],
    series: [
      { label: "Greenford", values: [72, 65, 40, 55, 30] },
      { label: "Rivermouth", values: [50, 68, 38, 60, 45] },
    ],
  },

  requirements: [
    "Một câu tổng quan nêu vật liệu nào được tái chế nhiều nhất và ít nhất nhìn chung, và khác biệt lớn nhất giữa hai thành phố nằm ở đâu.",
    "So sánh hai thành phố theo từng loại vật liệu hoặc theo nhóm vật liệu — không mô tả xong thành phố này rồi mới sang thành phố kia.",
    "Trích số liệu % cho mọi so sánh.",
    "Đây là số liệu của một năm duy nhất (2022), không có trục thời gian — tránh 'increase'/'decrease'; dùng ngôn ngữ so sánh (higher, lower, similar).",
  ],
  outline: [
    "Đoạn 1: diễn đạt lại đề — biểu đồ so sánh gì, ở đâu, năm nào.",
    "Đoạn 2: tổng quan — vật liệu được tái chế nhiều nhất ở mỗi thành phố, và khác biệt rõ nhất giữa hai nơi.",
    "Đoạn 3: các vật liệu mà Greenford tái chế nhiều hơn — kèm số liệu cụ thể.",
    "Đoạn 4: các vật liệu mà Rivermouth tái chế nhiều hơn, hoặc hai thành phố gần bằng nhau.",
  ],
  keyIdeas: [
    "Ngôn ngữ so sánh: 'a similar proportion', 'noticeably higher/lower than', 'roughly half again as much', 'the least-recycled material in both cities'.",
    "Nhóm vật liệu theo mức tái chế cao/thấp thay vì liệt kê tuần tự theo thứ tự trên biểu đồ.",
    "Vì không có yếu tố thời gian, tránh 'rose'/'fell' — chỉ dùng 'higher than' / 'lower than' / 'similar to'.",
  ],
  keyFeatures: [
    "Giấy là vật liệu được tái chế nhiều nhất ở Greenford (72%), trong khi vật liệu cao nhất ở Rivermouth là thuỷ tinh (68%).",
    "Nhựa là vật liệu được tái chế ít nhất ở cả hai thành phố (40% ở Greenford, 38% ở Rivermouth).",
    "Rivermouth tái chế rác thải thực phẩm nhiều hơn hẳn Greenford (45% so với 30%, cao hơn khoảng một nửa lần nữa).",
    "Thuỷ tinh và kim loại có tỷ lệ khá gần nhau giữa hai thành phố (65% so với 68%; 55% so với 60%).",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
