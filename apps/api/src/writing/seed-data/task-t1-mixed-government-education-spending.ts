import type { SeedWritingTask } from "./types";

export const taskT1MixedGovernmentEducationSpending: SeedWritingTask = {
  slug: "wrt-t1-mixed-government-education-spending",
  title: "Government spending on education",
  task: 1,
  category: "MIXED",
  topic: "Government",
  difficulty: "HARD",
  estimatedBand: "6.5-7.5",

  promptText:
    "The graph and chart below show government spending on education as a percentage of total government spending between 2000 and 2020, and the breakdown of the 2020 education budget by level of schooling, in one country.",
  instruction:
    "Summarise the information by selecting and reporting the main features, and make comparisons where relevant.",
  minimumWords: 150,
  recommendedMinutes: 20,

  chart: {
    kind: "MIXED",
    charts: [
      {
        kind: "LINE_GRAPH",
        unit: "% of total government spending",
        xAxisLabel: "Year",
        yAxisLabel: "Education spending (% of total budget)",
        xLabels: ["2000", "2005", "2010", "2015", "2020"],
        series: [{ label: "Education spending", values: [12, 14, 15, 17, 18] }],
      },
      {
        kind: "PIE_CHART",
        unit: "% of the 2020 education budget",
        slices: [
          { label: "Primary education", value: 35 },
          { label: "Secondary education", value: 30 },
          { label: "Higher education", value: 25 },
          { label: "Adult and vocational education", value: 10 },
        ],
      },
    ],
  },

  requirements: [
    "Đây là hai biểu đồ về CÙNG một chủ đề (ngân sách giáo dục) — cần liên kết chúng thành MỘT bài báo cáo, không viết hai bài tách rời.",
    "Biểu đồ đường (2000-2020) có yếu tố thời gian → dùng 'rose', 'increased steadily'; biểu đồ tròn (2020) là một lát cắt thời điểm → không dùng từ tăng/giảm cho nó.",
    "Câu tổng quan nên nêu cả xu hướng tổng ngân sách (tăng dần) VÀ điểm nổi bật của cơ cấu ngân sách 2020 (bậc học nào chiếm nhiều nhất).",
    "Phân bổ đoạn thân bài hợp lý: một đoạn cho xu hướng theo thời gian, một đoạn cho cơ cấu phân bổ — không dồn hết vào một đoạn.",
  ],
  outline: [
    "Đoạn 1: diễn đạt lại đề — biểu đồ đường thể hiện tỷ lệ chi tiêu cho giáo dục theo thời gian, biểu đồ tròn thể hiện cơ cấu ngân sách giáo dục năm 2020.",
    "Đoạn 2: tổng quan — tỷ lệ chi cho giáo dục tăng đều từ 2000 đến 2020, và trong năm 2020, giáo dục tiểu học chiếm phần lớn nhất ngân sách.",
    "Đoạn 3: mô tả xu hướng của biểu đồ đường qua các mốc năm, nhấn mạnh mức tăng tổng thể từ 12% lên 18%.",
    "Đoạn 4: mô tả cơ cấu ngân sách 2020 theo biểu đồ tròn, so sánh các bậc học với nhau.",
  ],
  keyIdeas: [
    "Từ nối giữa hai biểu đồ: 'Turning to the breakdown of this budget in 2020...', 'This increase in overall spending is reflected in...'.",
    "Có thể nhấn mạnh rằng ngân sách tăng nhưng vẫn ưu tiên giáo dục phổ thông (primary + secondary chiếm 65%) hơn giáo dục bậc cao.",
    "Tránh chỉ mô tả biểu đồ đường xong rồi mô tả biểu đồ tròn mà không có câu chuyển ý liên kết hai phần.",
  ],
  keyFeatures: [
    "Tỷ lệ chi tiêu cho giáo dục tăng đều đặn từ 12% năm 2000 lên 18% năm 2020, tăng tổng cộng 6 điểm phần trăm.",
    "Mức tăng lớn nhất trong một giai đoạn là từ 2010 (15%) đến 2015 (17%).",
    "Trong cơ cấu ngân sách giáo dục năm 2020, giáo dục tiểu học chiếm tỷ lệ cao nhất (35%), theo sau là giáo dục trung học (30%).",
    "Giáo dục đại học chiếm 25%, trong khi giáo dục người lớn và dạy nghề chiếm tỷ lệ thấp nhất, chỉ 10%.",
    "Giáo dục phổ thông (tiểu học + trung học) chiếm tổng cộng 65% ngân sách, gấp hơn hai lần phần dành cho đại học và dạy nghề cộng lại.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
