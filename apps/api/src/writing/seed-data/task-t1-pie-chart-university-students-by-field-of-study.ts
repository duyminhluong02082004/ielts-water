import type { SeedWritingTask } from "./types";

export const taskT1PieChartUniversityStudentsByFieldOfStudy: SeedWritingTask = {
  slug: "wrt-t1-pie-chart-university-students-by-field-of-study",
  title: "University students by field of study",
  task: 1,
  category: "PIE_CHART",
  topic: "Education",
  difficulty: "MEDIUM",
  estimatedBand: "5.5-6.5",

  promptText:
    "The chart below shows the proportion of university students in one country who were enrolled in six fields of study in 2024.",
  instruction:
    "Summarise the information by selecting and reporting the main features, and make comparisons where relevant.",
  minimumWords: 150,
  recommendedMinutes: 20,

  chart: {
    kind: "PIE_CHART",
    unit: "% of enrolled students",
    slices: [
      { label: "Engineering and Technology", value: 28 },
      { label: "Business and Management", value: 24 },
      { label: "Health Sciences", value: 18 },
      { label: "Arts and Humanities", value: 15 },
      { label: "Natural Sciences", value: 10 },
      { label: "Other fields", value: 5 },
    ],
  },

  requirements: [
    "Đây là biểu đồ tại MỘT thời điểm (2024) — không có yếu tố thời gian, nên không dùng từ 'tăng/giảm', chỉ so sánh tỷ lệ nhiều hơn/ít hơn.",
    "Câu tổng quan nên nêu ngành lớn nhất và ngành nhỏ nhất, không liệt kê hết 6 ngành.",
    "Dùng ngôn ngữ tỷ lệ phần trăm: 'accounted for', 'made up', 'just over a quarter', 'the smallest proportion'.",
    "Có thể nhóm các ngành nhỏ lại (ví dụ Arts, Natural Sciences, Other) thành một ý so sánh thay vì tách riêng từng ngành.",
  ],
  outline: [
    "Đoạn 1: diễn đạt lại đề — biểu đồ tròn thể hiện tỷ lệ sinh viên đại học theo ngành học, năm nào.",
    "Đoạn 2: tổng quan — ngành chiếm tỷ lệ cao nhất (Engineering) và thấp nhất (Other), hai ngành lớn nhất cộng lại chiếm hơn một nửa.",
    "Đoạn 3: mô tả chi tiết nhóm ngành lớn — Engineering, Business, Health Sciences với số liệu cụ thể.",
    "Đoạn 4: mô tả nhóm ngành còn lại — Arts, Natural Sciences, Other — và so sánh với nhóm lớn.",
  ],
  keyIdeas: [
    "Từ vựng tỷ lệ: 'just over a quarter' (24-28%), 'roughly a fifth' (18-20%), 'a small minority' (5-10%).",
    "Có thể so sánh hai ngành gần bằng nhau (Business 24% và Health 18% chênh không quá lớn) bằng 'slightly higher/lower than'.",
    "Tránh liệt kê máy móc 'X% ... Y% ...' liên tục — nên lồng ghép so sánh giữa các ngành.",
  ],
  keyFeatures: [
    "Engineering and Technology chiếm tỷ lệ cao nhất với 28% sinh viên.",
    "Business and Management đứng thứ hai với 24%, gần bằng Engineering.",
    "Health Sciences chiếm 18%, Arts and Humanities chiếm 15% — hai ngành này cộng lại vẫn thấp hơn Engineering và Business cộng lại.",
    "Natural Sciences (10%) và Other fields (5%) là hai nhóm chiếm tỷ lệ thấp nhất, với Other fields là nhóm nhỏ nhất trong biểu đồ.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
