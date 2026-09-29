import type { SeedWritingTask } from "./types";

// Ported from apps/web/src/data/writing/prompts/t1-table-international-students.ts
// (WRT-02) — same content, same authored figures, migrated into the DB seed
// shape, not rewritten.
export const taskT1TableInternationalStudents: SeedWritingTask = {
  slug: "wrt-t1-table-international-students",
  title: "International students in four countries",
  task: 1,
  category: "TABLE",
  topic: "Education",
  difficulty: "MEDIUM",
  estimatedBand: "6.0-7.0",

  promptText:
    "The table below shows the number of international students enrolled at universities in four countries in 2013 and 2023, and the percentage change over that period.",
  instruction:
    "Summarise the information by selecting and reporting the main features, and make comparisons where relevant.",
  minimumWords: 150,
  recommendedMinutes: 20,

  chart: {
    kind: "TABLE",
    columns: ["Country", "2013 (thousands)", "2023 (thousands)", "Change (%)"],
    rows: [
      { label: "Australia", cells: [250, 440, "+76"] },
      { label: "Canada", cells: [190, 420, "+121"] },
      { label: "Germany", cells: [280, 370, "+32"] },
      { label: "Japan", cells: [135, 230, "+70"] },
    ],
  },

  requirements: [
    "Một câu tổng quan: xu hướng chung của cả bốn nước, và nước nào nổi bật nhất.",
    "Phân biệt rõ hai thứ khác nhau: *tổng số* năm 2023 và *mức tăng* so với 2013. Nước có tổng cao nhất (Australia) không phải nước tăng nhiều nhất (Canada, cả về số tuyệt đối lẫn %).",
    "So sánh thứ hạng giữa hai năm — có nước nào vượt nước khác không?",
    "Trích số liệu cho mọi so sánh.",
  ],
  outline: [
    "Đoạn 1: diễn đạt lại đề — bảng thể hiện gì, ở đâu, hai mốc thời gian nào.",
    "Đoạn 2: tổng quan — cả bốn nước đều tăng; nước tăng nhanh nhất và nước tăng chậm nhất.",
    "Đoạn 3: hai nước tăng mạnh — Canada và Australia — số liệu và điều gì làm mỗi nước nổi bật.",
    "Đoạn 4: hai nước còn lại — Germany và Japan — và sự thay đổi thứ hạng so với 2013.",
  ],
  keyIdeas: [
    "Ngôn ngữ cho bảng: 'more than doubled', 'rose by roughly three-quarters', 'the smallest increase, at just under a third', 'overtook'.",
    "Câu chuyện của bảng này là *thay đổi thứ hạng*: nước dẫn đầu năm 2013 không còn dẫn đầu năm 2023. Bài tốt kể được câu chuyện đó.",
    "Đừng nhầm cột %: '+121' nghĩa là tăng thêm 121%, tức hơn gấp đôi — không phải 'tăng lên 121'.",
  ],
  keyFeatures: [
    "Cả bốn nước đều tăng số sinh viên quốc tế trong giai đoạn 2013–2023.",
    "Canada tăng mạnh nhất theo phần trăm — hơn gấp đôi (+121%), từ 190 lên 420 nghìn.",
    "Canada cũng tăng nhiều nhất về số tuyệt đối (+230 nghìn); Australia có tổng số cao nhất năm 2023 (440 nghìn) nhưng mức tăng thấp hơn (+190 nghìn, +76%).",
    "Germany dẫn đầu năm 2013 (280 nghìn) nhưng tăng chậm nhất (+32%), nên đến 2023 bị cả Australia và Canada vượt qua.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
