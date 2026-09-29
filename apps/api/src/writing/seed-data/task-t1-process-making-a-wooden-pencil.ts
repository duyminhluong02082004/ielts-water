import type { SeedWritingTask } from "./types";

export const taskT1ProcessMakingAWoodenPencil: SeedWritingTask = {
  slug: "wrt-t1-process-making-a-wooden-pencil",
  title: "How wooden pencils are manufactured",
  task: 1,
  category: "PROCESS",
  topic: "Work",
  difficulty: "HARD",
  estimatedBand: "6.5-7.5",

  promptText:
    "The diagram below shows the stages involved in manufacturing a wooden pencil.",
  instruction:
    "Summarise the information by selecting and reporting the main features, and make comparisons where relevant.",
  minimumWords: 150,
  recommendedMinutes: 20,

  chart: {
    kind: "PROCESS",
    steps: [
      {
        label: "Timber selection",
        description: "Blocks of cedar wood are selected and cut into thin wooden slats.",
      },
      {
        label: "Grooving",
        description: "Parallel grooves are cut along the length of each slat to hold the graphite cores.",
      },
      {
        label: "Inserting the core",
        description:
          "Graphite cores are laid into the grooves of one slat, and a second grooved slat is glued on top to sandwich the cores.",
      },
      {
        label: "Shaping",
        description:
          "The glued sandwich of wood and graphite is cut and shaped into individual hexagonal or round pencils.",
      },
      {
        label: "Painting",
        description: "Each pencil is coated with several layers of paint and left to dry between coats.",
      },
      {
        label: "Attaching the ferrule and eraser",
        description: "A metal ferrule and a rubber eraser are attached to one end of the pencil.",
      },
      {
        label: "Sharpening and packaging",
        description: "The opposite end of the pencil is sharpened, and the finished pencils are packaged for sale.",
      },
    ],
  },

  requirements: [
    "Quy trình có nhiều bước kỹ thuật (7 bước) — nên nhóm 2-3 bước gần nhau vào một đoạn thay vì viết một câu cho mỗi bước.",
    "Không có số liệu để trích dẫn — chỉ mô tả trình tự và bản chất từng công đoạn.",
    "Dùng câu bị động nhất quán vì đây là quy trình sản xuất công nghiệp, không phải hành động của một cá nhân cụ thể.",
    "Chú ý bước 'Inserting the core' có hai hành động song song (đặt lõi than chì + dán tấm gỗ thứ hai) — cần diễn đạt rõ mối liên hệ này.",
  ],
  outline: [
    "Đoạn 1: diễn đạt lại đề — sơ đồ mô tả quy trình sản xuất bút chì gỗ gồm 7 giai đoạn.",
    "Đoạn 2: tổng quan — quy trình bắt đầu từ nguyên liệu gỗ thô và kết thúc bằng bút chì hoàn chỉnh đã đóng gói, trải qua các công đoạn cắt gọt, lắp ráp và hoàn thiện.",
    "Đoạn 3: các bước chuẩn bị và lắp ráp — Timber selection, Grooving, Inserting the core, Shaping.",
    "Đoạn 4: các bước hoàn thiện — Painting, Attaching the ferrule and eraser, Sharpening and packaging.",
  ],
  keyIdeas: [
    "Từ vựng kỹ thuật cần diễn giải đơn giản cho người đọc không chuyên: 'ferrule' có thể giải thích là 'a small metal band'.",
    "Cấu trúc 'after the cores have been inserted, a second slat is glued on top' giúp nối hai hành động liên quan.",
    "Nên phân biệt rõ giai đoạn lắp ráp (assembly) và giai đoạn hoàn thiện (finishing) để bài có cấu trúc rõ ràng.",
  ],
  keyFeatures: [
    "Quy trình gồm 7 bước, bắt đầu từ Timber selection và kết thúc bằng Sharpening and packaging.",
    "Bước Inserting the core là bước duy nhất kết hợp hai vật liệu khác nhau (gỗ và than chì graphite) trong cùng một công đoạn.",
    "Painting là bước hoàn thiện bề mặt duy nhất, diễn ra sau khi bút chì đã được tạo hình (Shaping).",
    "Hai bộ phận phụ trợ — ferrule kim loại và tẩy cao su — chỉ được lắp vào ở bước gần cuối quy trình, trước khi bút chì được gọt nhọn.",
  ],

  origin: "ORIGINAL",
  author: "IELTS Water project (WRT-02)",
};
