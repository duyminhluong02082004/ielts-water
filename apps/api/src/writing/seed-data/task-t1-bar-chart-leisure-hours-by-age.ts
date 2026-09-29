import type { SeedWritingTask } from "./types";

// Ported from apps/web/src/data/writing/prompts/t1-bar-chart-leisure-hours-by-age.ts
// (WRT-02) — same content, same authored figures, migrated into the DB seed
// shape, not rewritten.
export const taskT1BarChartLeisureHoursByAge: SeedWritingTask = {
  slug: "wrt-t1-bar-chart-leisure-hours-by-age",
  title: "Weekly leisure time by age group",
  task: 1,
  category: "BAR_CHART",
  topic: "Society",
  difficulty: "MEDIUM",
  estimatedBand: "5.5-6.5",

  promptText:
    "The chart below shows the average number of hours per week that people in two age groups in one country spent on five leisure activities in 2023.",
  instruction:
    "Summarise the information by selecting and reporting the main features, and make comparisons where relevant.",
  minimumWords: 150,
  recommendedMinutes: 20,

  chart: {
    kind: "BAR_CHART",
    unit: "hours per week",
    categoryAxisLabel: "Leisure activity",
    valueAxisLabel: "Average hours per week",
    categories: [
      "Watching TV or streaming",
      "Using social media",
      "Sport and exercise",
      "Reading",
      "Meeting friends in person",
    ],
    series: [
      { label: "Aged 16-24", values: [9, 14, 4, 2, 8] },
      { label: "Aged 45-54", values: [13, 5, 3, 5, 5] },
    ],
  },

  requirements: [
    "Một câu tổng quan nêu điểm khác biệt lớn nhất giữa hai nhóm tuổi.",
    "So sánh hai nhóm *theo từng hoạt động* hoặc *theo nhóm hoạt động* — không mô tả nhóm này xong rồi nhóm kia.",
    "Trích số liệu (số giờ) cho những so sánh bạn nêu.",
    "Biểu đồ không có yếu tố thời gian — dùng thì hiện tại hoặc quá khứ đơn nhất quán (dữ liệu năm 2023 → quá khứ đơn là an toàn).",
  ],
  outline: [
    "Đoạn 1: diễn đạt lại đề — biểu đồ so sánh gì, giữa những ai, năm nào.",
    "Đoạn 2: tổng quan — hoạt động nào chiếm nhiều thời gian nhất ở mỗi nhóm, và khác biệt rõ nhất nằm ở đâu.",
    "Đoạn 3: các hoạt động mà nhóm trẻ dành nhiều thời gian hơn — với số liệu và mức chênh.",
    "Đoạn 4: các hoạt động mà nhóm lớn tuổi hơn dành nhiều thời gian hơn, và hoạt động hai nhóm gần bằng nhau.",
  ],
  keyIdeas: [
    "Ngôn ngữ so sánh: 'almost three times as many hours', 'nearly twice as long', 'roughly the same amount of time', 'the only activity where…'.",
    "Nhóm các hoạt động thay vì đi từng cột: hoạt động trên màn hình so với hoạt động ngoài màn hình có thể là một cách nhóm.",
    "Với biểu đồ không có thời gian, từ như 'increase' hay 'decrease' là sai — không có gì tăng giảm, chỉ có nhiều hơn / ít hơn.",
  ],
  keyFeatures: [
    "Khác biệt lớn nhất là mạng xã hội: nhóm 16-24 dành 14 giờ, gần gấp ba nhóm 45-54 (5 giờ).",
    "Xem TV / streaming là hoạt động chiếm nhiều thời gian nhất của nhóm 45-54 (13 giờ), cao hơn nhóm trẻ (9 giờ).",
    "Nhóm 45-54 đọc sách nhiều hơn gấp đôi (5 so với 2 giờ); nhóm 16-24 gặp bạn trực tiếp nhiều hơn (8 so với 5 giờ).",
    "Thể thao là hoạt động có mức chênh lệch nhỏ nhất giữa hai nhóm (4 so với 3 giờ) — hoạt động chiếm ít thời gian nhất lại khác nhau: đọc sách ở nhóm 16-24 (2 giờ), thể thao ở nhóm 45-54 (3 giờ).",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
