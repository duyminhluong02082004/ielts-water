import type { SeedWritingTask } from "./types";

// Original prompt authored for WRT-02 — invented, plausible figures for a
// generic country, not taken from any published dataset or real election.
export const taskT1LineGraphVoterTurnoutByAge: SeedWritingTask = {
  slug: "wrt-t1-line-graph-voter-turnout-by-age",
  title: "Voter turnout in national elections, by age group",
  task: 1,
  category: "LINE_GRAPH",
  topic: "Government",
  difficulty: "EASY",
  estimatedBand: "5.0-6.0",

  promptText:
    "The graph below shows voter turnout in national elections, by age group, in one country between 2005 and 2020.",
  instruction:
    "Summarise the information by selecting and reporting the main features, and make comparisons where relevant.",
  minimumWords: 150,
  recommendedMinutes: 20,

  chart: {
    kind: "LINE_GRAPH",
    unit: "%",
    xAxisLabel: "Year",
    yAxisLabel: "Voter turnout (%)",
    xLabels: ["2005", "2010", "2015", "2020"],
    series: [
      { label: "18-24", values: [42, 38, 33, 29] },
      { label: "25-44", values: [58, 55, 52, 50] },
      { label: "45-64", values: [68, 70, 71, 73] },
      { label: "65+", values: [75, 77, 80, 82] },
    ],
  },

  requirements: [
    "Một câu tổng quan nêu xu hướng trái ngược rõ nhất: nhóm trẻ giảm, nhóm lớn tuổi tăng.",
    "So sánh bốn nhóm tuổi với nhau — không mô tả tuần tự từng đường một.",
    "Trích số liệu (năm và %) cho mọi so sánh.",
    "Đây là dữ liệu theo thời gian thật (bốn kỳ bầu cử) — dùng thì và từ xu hướng phù hợp ('declined', 'rose steadily').",
  ],
  outline: [
    "Đoạn 1: diễn đạt lại đề — biểu đồ thể hiện gì, ở đâu, giai đoạn nào.",
    "Đoạn 2: tổng quan — xu hướng trái ngược giữa nhóm trẻ và nhóm lớn tuổi.",
    "Đoạn 3: hai nhóm giảm — 18-24 và 25-44 — kèm số liệu cụ thể.",
    "Đoạn 4: hai nhóm tăng — 45-64 và 65+ — và khoảng cách với nhóm trẻ nhất mở rộng ra sao.",
  ],
  keyIdeas: [
    "Ngôn ngữ xu hướng: 'declined steadily', 'fell by 13 percentage points', 'consistently the highest', 'the gap widened'.",
    "Câu chuyện chính là sự phân cực theo tuổi — không chỉ tăng/giảm đơn lẻ mà là hai xu hướng đối lập.",
    "Có thể nêu ngắn gọn nhóm nào có tỷ lệ đi bầu cao nhất và thấp nhất ở mỗi mốc thời gian.",
  ],
  keyFeatures: [
    "Tỷ lệ đi bầu của nhóm 18-24 giảm liên tục và mạnh nhất, từ 42% năm 2005 xuống còn 29% năm 2020 — giảm 13 điểm phần trăm.",
    "Ngược lại, nhóm 65 tuổi trở lên tăng đều qua từng kỳ bầu cử, từ 75% lên 82%, và luôn là nhóm có tỷ lệ đi bầu cao nhất.",
    "Nhóm 45-64 cũng tăng nhẹ (từ 68% lên 73%), trong khi nhóm 25-44 giảm nhẹ (từ 58% xuống 50%).",
    "Khoảng cách giữa nhóm cao tuổi nhất và nhóm trẻ nhất nới rộng đáng kể, từ 33 điểm phần trăm (2005) lên 53 điểm phần trăm (2020).",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
