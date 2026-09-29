import type { SeedWritingTask } from "./types";

export const taskT1MapCoastalVillageTourismDevelopment: SeedWritingTask = {
  slug: "wrt-t1-map-coastal-village-tourism-development",
  title: "Development of a coastal village for tourism",
  task: 1,
  category: "MAP",
  topic: "Tourism",
  difficulty: "EASY",
  estimatedBand: "5.0-6.0",

  promptText:
    "The maps below show the village of Port Elin in 2000 and the same village after it was developed for tourism in 2020.",
  instruction:
    "Summarise the information by selecting and reporting the main features, and make comparisons where relevant.",
  minimumWords: 150,
  recommendedMinutes: 20,

  chart: {
    kind: "MAP",
    beforeLabel: "Port Elin in 2000",
    afterLabel: "Port Elin in 2020",
    changes: [
      {
        label: "Fishing harbour",
        description: "Kept in the same location, but a marina for tourist boats was built alongside it.",
      },
      {
        label: "Farmland to the south",
        description: "Converted into a golf course and a hotel complex.",
      },
      {
        label: "Village centre",
        description:
          "The row of small shops was replaced by cafes, souvenir shops, and a tourist information centre.",
      },
      {
        label: "Coastal path",
        description: "Extended along the whole coastline and widened for cyclists and pedestrians.",
      },
      {
        label: "Empty land to the north",
        description: "Developed into a car park and a campsite for visitors.",
      },
    ],
  },

  requirements: [
    "Không có số liệu — chỉ mô tả vị trí và tính chất thay đổi của từng khu vực trên bản đồ.",
    "Dùng câu bị động: 'was converted into', 'was replaced by', 'was extended'.",
    "Nhấn mạnh chủ đề chung xuyên suốt các thay đổi: cả làng được cải tạo để phục vụ du lịch.",
    "Tổ chức theo khu vực (cảng cá, phía nam, trung tâm làng, đường ven biển, phía bắc) thay vì liệt kê rời rạc.",
  ],
  outline: [
    "Đoạn 1: diễn đạt lại đề — hai bản đồ thể hiện sự thay đổi của làng Port Elin từ 2000 đến 2020.",
    "Đoạn 2: tổng quan — chủ đề chung là làng chuyển từ một cộng đồng đánh cá nhỏ sang một điểm đến du lịch.",
    "Đoạn 3: thay đổi ở cảng cá và khu đất phía nam.",
    "Đoạn 4: thay đổi ở trung tâm làng, đường ven biển và khu đất phía bắc.",
  ],
  keyIdeas: [
    "Từ vựng: 'was transformed into a tourist destination', 'catering to visitors'.",
    "Có thể so sánh quy mô: khu vực nào thay đổi mạnh nhất (farmland → golf course và hotel) so với khu chỉ được bổ sung thêm (fishing harbour).",
    "Tránh mô tả từng thay đổi bằng câu rời rạc — nên liên kết bằng từ nối 'in addition', 'similarly'.",
  ],
  keyFeatures: [
    "Cảng cá (fishing harbour) vẫn giữ nguyên vị trí nhưng có thêm bến du thuyền (marina) dành cho khách du lịch.",
    "Đất nông nghiệp phía nam được chuyển đổi thành sân golf và khu khách sạn.",
    "Các cửa hàng nhỏ ở trung tâm làng được thay bằng quán cà phê, cửa hàng lưu niệm và trung tâm thông tin du lịch.",
    "Đường ven biển được kéo dài dọc toàn bộ bờ biển và mở rộng thêm cho người đi xe đạp và đi bộ.",
    "Khu đất trống phía bắc được phát triển thành bãi đỗ xe và khu cắm trại cho du khách.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
