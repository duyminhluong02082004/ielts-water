import type { SeedWritingTask } from "./types";

export const taskT1PieChartSmartphoneScreenTimeByActivity: SeedWritingTask = {
  slug: "wrt-t1-pie-chart-smartphone-screen-time-by-activity",
  title: "How adults spend their smartphone screen time",
  task: 1,
  category: "PIE_CHART",
  topic: "Technology",
  difficulty: "EASY",
  estimatedBand: "5.0-6.0",

  promptText:
    "The chart below shows the average proportion of daily smartphone screen time that adults in one country spent on six categories of app in 2023.",
  instruction:
    "Summarise the information by selecting and reporting the main features, and make comparisons where relevant.",
  minimumWords: 150,
  recommendedMinutes: 20,

  chart: {
    kind: "PIE_CHART",
    unit: "% of daily screen time",
    slices: [
      { label: "Social media", value: 32 },
      { label: "Messaging apps", value: 20 },
      { label: "Video streaming", value: 18 },
      { label: "Gaming", value: 12 },
      { label: "Web browsing", value: 10 },
      { label: "Other apps", value: 8 },
    ],
  },

  requirements: [
    "Một câu tổng quan nêu hoạt động chiếm nhiều thời gian sử dụng nhất và ít nhất.",
    "Không có mốc thời gian so sánh (chỉ 2023) — dùng thì hiện tại đơn hoặc quá khứ đơn nhất quán, không dùng 'increase/decrease'.",
    "Dùng số liệu phần trăm cụ thể để minh hoạ mọi so sánh, không nói chung chung.",
    "Có thể nhóm ba hoạt động cuối (Gaming, Web browsing, Other apps) vào một ý vì tỷ lệ khá gần nhau.",
  ],
  outline: [
    "Đoạn 1: diễn đạt lại đề — biểu đồ tròn thể hiện tỷ lệ thời gian sử dụng smartphone theo loại ứng dụng.",
    "Đoạn 2: tổng quan — Social media chiếm tỷ lệ cao nhất, Other apps thấp nhất, hơn nửa thời gian dùng cho social media và messaging.",
    "Đoạn 3: hai nhóm chiếm tỷ lệ lớn nhất — Social media và Messaging — với số liệu.",
    "Đoạn 4: các nhóm còn lại — Video streaming, Gaming, Web browsing, Other apps.",
  ],
  keyIdeas: [
    "Từ vựng: 'nearly a third', 'one-fifth', 'the smallest share of screen time'.",
    "So sánh Social media với Messaging bằng 'considerably more than' vì chênh 12 điểm phần trăm.",
    "Tránh lặp từ 'percent' liên tục — có thể dùng 'a fifth', 'just under a third'.",
  ],
  keyFeatures: [
    "Social media chiếm tỷ lệ cao nhất với 32% tổng thời gian sử dụng.",
    "Messaging apps đứng thứ hai với 20%, và Video streaming theo sau với 18%.",
    "Gaming chiếm 12%, Web browsing chiếm 10% — hai mức này khá gần nhau.",
    "Other apps chiếm tỷ lệ thấp nhất, chỉ 8% tổng thời gian sử dụng smartphone.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
