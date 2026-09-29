import type { SeedWritingTask } from "./types";

// Original prompt authored for WRT-02 — invented, fictional country names
// ("Nordvik", "Solara") and figures, not taken from any published dataset or
// real country.
export const taskT1BarChartExerciseByAgeTwoCountries: SeedWritingTask = {
  slug: "wrt-t1-bar-chart-exercise-by-age-two-countries",
  title: "Meeting recommended exercise levels, by age group, in two countries",
  task: 1,
  category: "BAR_CHART",
  topic: "Health",
  difficulty: "HARD",
  estimatedBand: "7.0-8.0",

  promptText:
    "The chart below shows the percentage of adults who met the recommended level of weekly physical activity, in four age groups, in Nordvik and Solara, in 2021.",
  instruction:
    "Summarise the information by selecting and reporting the main features, and make comparisons where relevant.",
  minimumWords: 150,
  recommendedMinutes: 20,

  chart: {
    kind: "BAR_CHART",
    unit: "%",
    categoryAxisLabel: "Age group",
    valueAxisLabel: "Adults meeting recommended activity level (%)",
    categories: ["18-29", "30-44", "45-59", "60+"],
    series: [
      { label: "Nordvik", values: [68, 54, 45, 38] },
      { label: "Solara", values: [52, 58, 50, 60] },
    ],
  },

  requirements: [
    "Một câu tổng quan nêu điểm đặc biệt nhất: hai nước có xu hướng gần như ngược chiều nhau theo nhóm tuổi.",
    "Chỉ ra rõ nhóm tuổi nào là nơi thứ hạng giữa hai nước đổi chỗ.",
    "So sánh hai nước theo từng nhóm tuổi, có trích số liệu %.",
    "Nhóm tuổi là biến có thứ tự (trẻ → già) nhưng KHÔNG phải dữ liệu theo thời gian của cùng một nhóm người — mỗi cột là một nhóm tuổi khác nhau tại cùng một thời điểm (2021). Có thể dùng cụm như 'falls across the age groups' vì tuổi có thứ tự, nhưng tránh ngụ ý đây là một người/nhóm được theo dõi qua thời gian.",
  ],
  outline: [
    "Đoạn 1: diễn đạt lại đề — biểu đồ so sánh gì, ở đâu, năm nào.",
    "Đoạn 2: tổng quan — xu hướng gần như ngược chiều giữa hai nước, và nhóm tuổi nơi thứ hạng đổi chỗ.",
    "Đoạn 3: Nordvik — từ tỷ lệ cao nhất ở nhóm trẻ nhất đến thấp nhất ở nhóm già nhất, kèm số liệu.",
    "Đoạn 4: Solara — xu hướng tăng dần theo nhóm tuổi, và khoảng cách với Nordvik ở nhóm cao tuổi nhất.",
  ],
  keyIdeas: [
    "Ngôn ngữ cho xu hướng ngược chiều: 'while X falls..., Y rises', 'the gap narrows/widens', 'the two countries swap positions between...'.",
    "Từ như 'overtakes' hữu ích khi mô tả điểm đổi thứ hạng, dù đây là biểu đồ cột chứ không phải biểu đồ đường.",
    "Nhấn mạnh cả điểm bắt đầu (18-29) và điểm kết thúc (60+) để làm rõ mức độ đảo ngược giữa hai nước.",
  ],
  keyFeatures: [
    "Ở nhóm 18-29, Nordvik có tỷ lệ cao hơn hẳn Solara (68% so với 52%), nhưng đây cũng là mức cao nhất của Nordvik trong cả bốn nhóm tuổi.",
    "Từ nhóm 30-44 trở đi, Solara vượt qua Nordvik và duy trì vị trí cao hơn ở mọi nhóm tuổi còn lại.",
    "Nordvik giảm dần qua từng nhóm tuổi, từ 68% xuống còn 38% ở nhóm 60 tuổi trở lên — mức thấp nhất trong toàn bộ biểu đồ.",
    "Solara có xu hướng ngược lại: thấp nhất ở nhóm trẻ nhất (52%) nhưng cao nhất ở nhóm 60+ (60%), cách biệt 22 điểm phần trăm so với Nordvik ở nhóm này.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
