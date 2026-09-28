// Presentation-only supplementary copy for REGISTERED lessons (a real
// ReadingLesson exists in reading-lessons.ts). Every other card field —
// title, source, topic, difficulty, estimatedTime, publication status,
// passage/question counts, question types — is derived from the
// canonical ReadingLesson via readingListingMetadata.ts. This map exists
// only for the one piece of marketing copy that has no canonical home
// (ReadingLesson has no `description` field). A registered lesson with no
// entry here falls back to lesson.subtitle — see readingListingMetadata.ts.
export const registeredLessonDescriptions: Record<string, string> = {
  "kakapo-demo":
    "Bài đọc IELTS về loài vẹt kākāpō do giáo viên biên soạn, có giải thích dựa trên bằng chứng, tóm tắt từng đoạn và thẻ từ vựng.",
  "urban-farming-demo":
    "Bài demo một đoạn văn để thử luyện tập theo bài đọc, gom nhóm câu hỏi và tính giờ linh hoạt.",
  "urban-noise-demo":
    "Bài demo một đoạn văn dài hơn, sát với đề thi IELTS thật, về tâm lý học tiếng ồn đô thị — có dạng Nối tiêu đề gây nhiễu, từ vựng học thuật phong phú hơn và hỗ trợ đầy đủ Chế độ Học.",
  "full-reading-test-demo":
    "Bài demo đầy đủ 3 đoạn văn để thử luồng thiết lập theo phong cách đề thi IELTS thật, chọn đoạn văn và Chế độ Thi.",
};

// UNREGISTERED "Coming soon" placeholders — no ReadingLesson exists for
// these ids, so there is nothing canonical to derive from. Every field
// here is manually authored on purpose. These never receive a
// learnerState (see learnerLessonState.ts) and are excluded from the
// Question Type / Topic filter option lists, which are derived only from
// real, registered lesson data.
export type ReadingComingSoonEntry = {
  id: string;
  title: string;
  source: string;
  topic: string;
  difficulty?: string;
  estimatedTime: number;
  description: string;
  placeholderPassages?: number;
  placeholderQuestions?: number;
  placeholderQuestionTypes?: string[];
};

export const comingSoonReadingTests: ReadingComingSoonEntry[] = [
  {
    id: "ai-writing-future",
    title: "AI and the Future of Writing",
    source: "Teacher-created Demo",
    topic: "Technology & Education",
    difficulty: "Band 6.5 - 7.5",
    estimatedTime: 20,
    description:
      "Bài demo Chế độ Học tập trung vào từ vựng học thuật, cấu trúc lập luận và các bẫy liên quan đến AI.",
    placeholderPassages: 1,
    placeholderQuestions: 14,
    placeholderQuestionTypes: ["Matching Information", "Multiple Choice"],
  },
  {
    id: "urban-green-spaces",
    title: "Urban Green Spaces",
    source: "Teacher-created Demo",
    topic: "Cities & Environment",
    difficulty: "Band 6.0 - 7.0",
    estimatedTime: 20,
    description:
      "Bài luyện tập cho học viên gặp khó khăn với mục đích đoạn văn, diễn đạt lại (paraphrase) và từ vựng môi trường.",
    placeholderPassages: 1,
    placeholderQuestions: 13,
    placeholderQuestionTypes: ["Matching Headings", "Summary Completion"],
  },
];
