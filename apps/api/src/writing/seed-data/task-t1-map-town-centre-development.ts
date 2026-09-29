import type { SeedWritingTask } from "./types";

export const taskT1MapTownCentreDevelopment: SeedWritingTask = {
  slug: "wrt-t1-map-town-centre-development",
  title: "Changes to a town centre between 1995 and 2025",
  task: 1,
  category: "MAP",
  topic: "Cities",
  difficulty: "MEDIUM",
  estimatedBand: "6.0-7.0",

  promptText:
    "The maps below show the town centre of Millbrook in 1995 and the same area in 2025.",
  instruction:
    "Summarise the information by selecting and reporting the main features, and make comparisons where relevant.",
  minimumWords: 150,
  recommendedMinutes: 20,

  chart: {
    kind: "MAP",
    beforeLabel: "Millbrook town centre in 1995",
    afterLabel: "Millbrook town centre in 2025",
    changes: [
      {
        label: "Riverside factory",
        description: "Demolished and replaced by a park with walking paths along the river.",
      },
      {
        label: "Old cinema",
        description: "Demolished and replaced with a three-storey shopping mall.",
      },
      {
        label: "Train station",
        description: "Extended and modernised, with a new car park added on its north side.",
      },
      {
        label: "Residential area",
        description:
          "Expanded eastward, with the original terraced houses replaced by taller apartment blocks.",
      },
      {
        label: "Main road",
        description: "Widened from two lanes to four lanes, and a separate cycle lane was added alongside it.",
      },
    ],
  },

  requirements: [
    "Bản đồ KHÔNG có số liệu để trích dẫn — tập trung vào vị trí và tính chất của sự thay đổi, không bịa số liệu.",
    "Dùng câu bị động cho các thay đổi vì tác nhân thực hiện không quan trọng: 'was demolished', 'was replaced', 'was widened'.",
    "Tổ chức bài theo khu vực địa lý (ví dụ: khu vực ven sông, khu trung tâm, khu dân cư) thay vì liệt kê ngẫu nhiên.",
    "Dùng động từ chỉ thay đổi đa dạng: 'demolished', 'replaced', 'expanded', 'widened', 'modernised' — tránh lặp 'changed' liên tục.",
  ],
  outline: [
    "Đoạn 1: diễn đạt lại đề — hai bản đồ thể hiện sự thay đổi của trung tâm thị trấn Millbrook từ 1995 đến 2025.",
    "Đoạn 2: tổng quan — thay đổi lớn nhất là khu công nghiệp ven sông biến thành không gian công cộng, và hạ tầng giao thông được nâng cấp toàn diện.",
    "Đoạn 3: các thay đổi ở khu trung tâm — riverside factory thành park, old cinema thành shopping mall.",
    "Đoạn 4: các thay đổi về hạ tầng và nhà ở — train station, residential area, main road.",
  ],
  keyIdeas: [
    "Từ vựng vị trí: 'to the north of', 'alongside', 'in the same location as before'.",
    "Có thể mở đầu đoạn tổng quan bằng nhận xét chung: khu vực chuyển từ công nghiệp/nhà ở thấp tầng sang thương mại/dân cư cao tầng.",
    "Tránh dùng thì hiện tại hoàn thành — đây là so sánh giữa hai mốc thời gian cố định, nên dùng quá khứ đơn cho các thay đổi.",
  ],
  keyFeatures: [
    "Nhà máy ven sông (riverside factory) bị phá bỏ và thay bằng công viên có đường đi bộ dọc sông.",
    "Rạp chiếu phim cũ (old cinema) được thay thế bằng trung tâm thương mại ba tầng.",
    "Ga tàu (train station) được mở rộng và hiện đại hoá, có thêm bãi đỗ xe mới ở phía bắc.",
    "Khu dân cư mở rộng về phía đông, nhà phố thấp tầng được thay bằng các toà chung cư cao hơn.",
    "Trục đường chính được mở rộng từ hai làn lên bốn làn và có thêm làn đường riêng cho xe đạp.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
