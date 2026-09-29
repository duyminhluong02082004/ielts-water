import type { SeedWritingTask } from "./types";

export const taskT1TableDailySugarIntakeByAgeGroup: SeedWritingTask = {
  slug: "wrt-t1-table-daily-sugar-intake-by-age-group",
  title: "Average daily added sugar intake by age group",
  task: 1,
  category: "TABLE",
  topic: "Health",
  difficulty: "MEDIUM",
  estimatedBand: "6.0-7.0",

  promptText:
    "The table below shows the average daily intake of added sugar (in grams) from three sources for five age groups in one country in 2023.",
  instruction:
    "Summarise the information by selecting and reporting the main features, and make comparisons where relevant.",
  minimumWords: 150,
  recommendedMinutes: 20,

  chart: {
    kind: "TABLE",
    columns: ["Age group", "Sugary drinks (g)", "Snacks & confectionery (g)", "Processed food (g)", "Total added sugar (g)"],
    rows: [
      { label: "Children (5-12)", cells: [35, 28, 12, 75] },
      { label: "Teenagers (13-18)", cells: [42, 30, 18, 90] },
      { label: "Adults (19-40)", cells: [28, 12, 20, 60] },
      { label: "Adults (41-65)", cells: [12, 8, 20, 40] },
      { label: "Seniors (65+)", cells: [8, 6, 10, 24] },
    ],
  },

  requirements: [
    "Bảng có nhiều số liệu — chọn lọc những con số nổi bật nhất (cao nhất/thấp nhất/điểm giao) thay vì đọc từng ô.",
    "Tìm khuôn mẫu (pattern) xuyên suốt các hàng: ở đây có sự 'đổi ngôi' nguồn đường chính giữa nhóm trẻ và nhóm lớn tuổi.",
    "Một câu tổng quan nêu nhóm tuổi có tổng lượng đường cao nhất và thấp nhất.",
    "Dùng ngôn ngữ so sánh giữa các cột (nguồn đường) và giữa các hàng (nhóm tuổi), không mô tả tuần tự từng hàng.",
  ],
  outline: [
    "Đoạn 1: diễn đạt lại đề — bảng thể hiện lượng đường tiêu thụ hằng ngày từ ba nguồn theo năm nhóm tuổi.",
    "Đoạn 2: tổng quan — Teenagers có tổng lượng đường cao nhất, Seniors thấp nhất; nguồn đường chính đổi từ đồ uống có đường (nhóm trẻ) sang thực phẩm chế biến sẵn (nhóm lớn tuổi).",
    "Đoạn 3: nhóm tuổi trẻ (Children, Teenagers, Adults 19-40) — đồ uống có đường là nguồn lớn nhất.",
    "Đoạn 4: nhóm tuổi lớn hơn (Adults 41-65, Seniors) — thực phẩm chế biến sẵn vượt lên thành nguồn lớn nhất, tổng lượng đường giảm dần theo tuổi.",
  ],
  keyIdeas: [
    "Từ vựng: 'the largest source of added sugar shifted from... to...', 'overtook', 'the highest total intake'.",
    "Có thể dùng cột Total để dẫn dắt so sánh tổng thể trước khi đi vào từng nguồn.",
    "Tránh liệt kê cả 5 hàng x 4 cột — chỉ chọn số liệu minh hoạ cho từng so sánh.",
  ],
  keyFeatures: [
    "Teenagers (13-18) có tổng lượng đường cao nhất (90g/ngày), cao hơn Children (75g) và gấp gần 4 lần Seniors (24g).",
    "Ở Children, Teenagers và Adults 19-40, sugary drinks là nguồn đường lớn nhất (35g, 42g, 28g tương ứng).",
    "Từ nhóm Adults 41-65 trở đi, processed food vượt lên thành nguồn lớn nhất (20g so với 12g sugary drinks ở nhóm 41-65; 10g so với 8g ở Seniors).",
    "Tổng lượng đường giảm dần theo độ tuổi từ Teenagers (90g) xuống Seniors (24g), ngoại trừ Children thấp hơn Teenagers dù là nhóm tuổi trẻ nhất.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
