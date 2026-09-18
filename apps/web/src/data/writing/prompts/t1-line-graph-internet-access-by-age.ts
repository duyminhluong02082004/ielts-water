import type { WritingTask1Prompt } from "../../../types/writing.types";
import { ORIGINAL_PROVENANCE, ORIGINAL_SOURCE, task1Body } from "./shared";

// Figures are authored for this prompt — plausible, internally consistent,
// and not taken from any published dataset.
export const t1LineGraphInternetAccessByAge: WritingTask1Prompt = {
  id: "wrt-t1-line-graph-internet-access-by-age",
  title: "Household internet access by age group",
  examType: "IELTS",
  skill: "WRITING",
  task: 1,
  category: "LINE_GRAPH",
  status: "PUBLISHED",
  topic: "Technology",
  difficulty: "Band 6.0-7.0",
  source: ORIGINAL_SOURCE,
  provenance: ORIGINAL_PROVENANCE,

  prompt: task1Body(
    "The graph below shows the percentage of households with internet access in one European country between 2010 and 2022, according to the age of the head of the household.",
  ),

  chart: {
    kind: "LINE_GRAPH",
    unit: "%",
    xAxisLabel: "Year",
    yAxisLabel: "Households with internet access (%)",
    xLabels: ["2010", "2014", "2018", "2022"],
    series: [
      { label: "Under 35", values: [78, 91, 97, 99] },
      { label: "35–54", values: [65, 84, 94, 98] },
      { label: "55–64", values: [42, 63, 82, 93] },
      { label: "65 and over", values: [18, 35, 58, 77] },
    ],
  },

  guidance: {
    requirements: [
      "Một câu tổng quan nêu xu hướng chung của cả bốn nhóm và điểm nổi bật nhất.",
      "Mô tả và so sánh các nhóm — không mô tả từng đường riêng lẻ rồi thôi.",
      "Trích số liệu cụ thể (năm và %) cho những điểm bạn nêu.",
      "Không giải thích nguyên nhân, không nêu ý kiến. Task 1 chỉ mô tả.",
    ],
    outline: [
      "Đoạn 1: diễn đạt lại đề bằng lời của bạn — biểu đồ thể hiện gì, ở đâu, khoảng thời gian nào.",
      "Đoạn 2: tổng quan — xu hướng chung và sự thay đổi lớn nhất, không có số liệu chi tiết.",
      "Đoạn 3: hai nhóm trẻ hơn — điểm xuất phát, mức tăng, và việc chúng gần chạm mức tối đa từ khi nào.",
      "Đoạn 4: hai nhóm lớn tuổi hơn — điểm xuất phát thấp, mức tăng lớn, và khoảng cách với các nhóm khác thu hẹp ra sao.",
    ],
    keyIdeas: [
      "Ngôn ngữ xu hướng cho mức tăng khác nhau: 'rose steadily', 'climbed sharply', 'more than quadrupled', 'approached 100%'.",
      "So sánh khoảng cách ở đầu và cuối: chênh lệch giữa nhóm cao nhất và thấp nhất là bao nhiêu điểm năm 2010, và bao nhiêu năm 2022?",
      "Tránh liệt kê cả 16 con số — chọn những con số làm nổi bật xu hướng.",
    ],
    keyFeatures: [
      "Cả bốn nhóm đều tăng liên tục suốt giai đoạn; không nhóm nào giảm.",
      "Nhóm dưới 35 đã gần như phổ cập từ 2014 (91%) và đạt 99% năm 2022.",
      "Nhóm 65 tuổi trở lên tăng mạnh nhất — từ 18% lên 77%, hơn gấp bốn lần — nhưng vẫn thấp nhất ở mọi thời điểm.",
      "Khoảng cách giữa nhóm cao nhất và thấp nhất thu hẹp từ 60 điểm phần trăm (2010) xuống còn 22 (2022).",
    ],
  },
};
