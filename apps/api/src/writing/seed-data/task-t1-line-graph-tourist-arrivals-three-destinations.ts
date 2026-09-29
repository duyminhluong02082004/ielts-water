import type { SeedWritingTask } from "./types";

// Original prompt authored for WRT-02 — invented destination names
// ("Bluewater Coast", "Palm Harbour", "Coral Bay") and figures, not taken
// from any published dataset.
export const taskT1LineGraphTouristArrivalsThreeDestinations: SeedWritingTask = {
  slug: "wrt-t1-line-graph-tourist-arrivals-three-destinations",
  title: "International tourist arrivals in three coastal destinations",
  task: 1,
  category: "LINE_GRAPH",
  topic: "Tourism",
  difficulty: "MEDIUM",
  estimatedBand: "6.0-7.0",

  promptText:
    "The graph below shows the number of international tourist arrivals, in millions, in three coastal destinations between 2005 and 2019.",
  instruction:
    "Summarise the information by selecting and reporting the main features, and make comparisons where relevant.",
  minimumWords: 150,
  recommendedMinutes: 20,

  chart: {
    kind: "LINE_GRAPH",
    unit: "millions of arrivals",
    xAxisLabel: "Year",
    yAxisLabel: "International tourist arrivals (millions)",
    xLabels: ["2005", "2010", "2015", "2019"],
    series: [
      { label: "Bluewater Coast", values: [2, 4, 7, 9] },
      { label: "Palm Harbour", values: [5, 6, 6, 7] },
      { label: "Coral Bay", values: [1, 3, 6, 10] },
    ],
  },

  requirements: [
    "Một câu tổng quan nêu xu hướng chung (cả ba điểm đến đều tăng) và điểm đáng chú ý nhất — sự đổi ngôi giữa điểm đến dẫn đầu.",
    "So sánh ba điểm đến với nhau — không mô tả từng đường riêng lẻ rồi thôi.",
    "Trích số liệu (năm và triệu lượt khách) cho các so sánh.",
    "Đây là dữ liệu theo thời gian thật (2005-2019), khác với biểu đồ không có trục thời gian — có thể dùng từ xu hướng như 'rose', 'grew' một cách an toàn.",
  ],
  outline: [
    "Đoạn 1: diễn đạt lại đề — biểu đồ thể hiện gì, ở đâu, khoảng thời gian nào.",
    "Đoạn 2: tổng quan — cả ba điểm đến đều tăng, nhưng thứ hạng đổi chỗ rõ rệt.",
    "Đoạn 3: Palm Harbour và Bluewater Coast — từ dẫn đầu đến bị vượt qua, kèm số liệu.",
    "Đoạn 4: Coral Bay — tăng trưởng nhanh nhất và vị trí dẫn đầu vào năm cuối.",
  ],
  keyIdeas: [
    "Ngôn ngữ xu hướng: 'grew steadily', 'increased tenfold', 'overtook', 'the gap between... widened/narrowed'.",
    "Nhấn mạnh câu chuyện đổi ngôi — điểm đến dẫn đầu năm 2005 không còn dẫn đầu năm 2019 — làm bài nổi bật hơn là chỉ liệt kê số liệu.",
    "Có thể nêu mốc năm 2015, khi cả ba điểm đến có số liệu khá gần nhau, trước khi tách biệt rõ vào năm cuối.",
  ],
  keyFeatures: [
    "Coral Bay bắt đầu thấp nhất (1 triệu năm 2005) nhưng tăng nhanh nhất, đạt 10 triệu năm 2019 — gấp mười lần con số ban đầu và cao nhất trong ba điểm đến.",
    "Palm Harbour dẫn đầu năm 2005 (5 triệu) nhưng tăng chậm nhất, chỉ đạt 7 triệu năm 2019 — thấp nhất trong ba điểm đến ở năm cuối.",
    "Bluewater Coast tăng đều đặn trong suốt giai đoạn, từ 2 lên 9 triệu, vượt qua Palm Harbour vào khoảng năm 2015.",
    "Đến năm 2015, cả ba điểm đến có số lượng khách khá gần nhau (6-7 triệu) trước khi tách biệt rõ rệt vào năm 2019.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
