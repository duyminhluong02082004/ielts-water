import type { SelfRating, SelfReviewDimension, SpeakingFailure } from "../../lib/api/speakingClient";
import type { RecorderError } from "../../lib/speaking/useAudioRecorder";

// Every learner-facing Speaking string built from an internal value goes
// through here, so no slug, enum or error code reaches the screen.

export const PART_LABELS: Record<1 | 2 | 3, string> = {
  1: "Part 1",
  2: "Part 2",
  3: "Part 3",
};

export const PART_TITLES: Record<1 | 2 | 3, string> = {
  1: "Giới thiệu & phỏng vấn",
  2: "Nói một mình (Cue Card)",
  3: "Thảo luận hai chiều",
};

export const PART_DESCRIPTIONS: Record<1 | 2 | 3, string> = {
  1: "Câu hỏi ngắn về bản thân, gia đình, sở thích — trả lời tự nhiên trong khoảng 20–30 giây.",
  2: "Một phút chuẩn bị với cue card, rồi nói liền mạch 1–2 phút về một chủ đề.",
  3: "Câu hỏi sâu hơn về chủ đề của Part 2 — giải thích, so sánh, đưa ví dụ và quan điểm.",
};

const CATEGORY_LABELS: Record<string, string> = {
  HOMETOWN: "Quê hương",
  HOME: "Nhà ở",
  STUDY: "Học tập",
  WORK: "Công việc",
  FAMILY: "Gia đình",
  FRIENDS: "Bạn bè",
  HOBBIES: "Sở thích",
  FOOD: "Ẩm thực",
  TRANSPORT: "Giao thông",
  TECHNOLOGY: "Công nghệ",
  WEATHER: "Thời tiết",
  SHOPPING: "Mua sắm",
  PEOPLE: "Con người",
  PLACES: "Địa điểm",
  OBJECTS: "Đồ vật",
  EXPERIENCES: "Trải nghiệm",
  ACTIVITIES: "Hoạt động",
  EVENTS: "Sự kiện",
  EDUCATION: "Giáo dục",
  TRAVEL: "Du lịch",
};

export function getCategoryLabel(category: string): string {
  return CATEGORY_LABELS[category] ?? category.charAt(0) + category.slice(1).toLowerCase();
}

export const DIFFICULTY_LABELS: Record<string, string> = { EASY: "Dễ", MEDIUM: "Trung bình", HARD: "Khó" };

export const DISCUSSION_FOCUS_LABELS: Record<string, string> = {
  EXPLANATION: "Giải thích",
  OPINION: "Quan điểm",
  COMPARISON: "So sánh",
  CAUSE_EFFECT: "Nguyên nhân – kết quả",
  PREDICTION: "Dự đoán",
  EXAMPLES: "Ví dụ",
};

export const SELF_REVIEW_DIMENSIONS: { key: SelfReviewDimension; label: string; hint: string }[] = [
  { key: "fluency", label: "Fluency", hint: "Nói trôi chảy, ít ngập ngừng" },
  { key: "vocabulary", label: "Vocabulary", hint: "Dùng từ đa dạng, đúng ngữ cảnh" },
  { key: "grammar", label: "Grammar", hint: "Câu đúng ngữ pháp, có câu phức" },
  { key: "pronunciation", label: "Pronunciation", hint: "Phát âm rõ, dễ nghe" },
  { key: "confidence", label: "Confidence", hint: "Tự tin, giữ được mạch nói" },
];

export const SELF_RATING_OPTIONS: { value: SelfRating; label: string }[] = [
  { value: "POOR", label: "Chưa tốt" },
  { value: "FAIR", label: "Tạm được" },
  { value: "GOOD", label: "Tốt" },
  { value: "VERY_GOOD", label: "Rất tốt" },
];

export function getRecorderErrorMessage(error: RecorderError): string {
  switch (error) {
    case "no_microphone":
      return "Không tìm thấy micro. Hãy kết nối micro rồi thử lại.";
    case "microphone_busy":
      return "Micro đang được ứng dụng khác sử dụng. Hãy đóng ứng dụng đó rồi thử lại.";
    case "not_supported":
      return "Cần quyền truy cập micro để luyện Speaking, nhưng trình duyệt hoặc thiết bị này không ghi âm được.";
    case "too_short":
      return "Bản ghi quá ngắn (dưới 1 giây). Hãy ghi âm lại.";
    case "recording_failed":
      return "Ghi âm bị lỗi. Hãy thử lại.";
  }
}

export const MICROPHONE_DENIED_MESSAGE =
  "Bạn đã chặn quyền truy cập micro. Hãy cho phép micro trong cài đặt trình duyệt rồi thử lại.";

export const RECORDING_UNSUPPORTED_MESSAGE =
  "Cần quyền truy cập micro để luyện Speaking, nhưng trình duyệt này chưa hỗ trợ ghi âm. Hãy dùng Chrome, Edge, Firefox hoặc Safari bản mới.";

export function getSpeakingFailureMessage(failure: SpeakingFailure): string {
  switch (failure.kind) {
    case "not_authenticated":
      return "Phiên đăng nhập đã hết. Hãy đăng nhập lại để lưu bản ghi.";
    case "network":
      return "Không kết nối được máy chủ. Bản ghi vẫn còn trên máy — hãy thử lưu lại.";
    case "storage_unavailable":
      return "Hệ thống lưu ghi âm hiện chưa sẵn sàng. Bản ghi vẫn còn trên máy — hãy thử lại sau.";
    case "too_large":
      return "Bản ghi quá lớn để lưu. Hãy ghi âm lại ngắn hơn.";
    case "unsupported_audio":
      return "Định dạng ghi âm của trình duyệt này chưa được hỗ trợ.";
    case "empty_recording":
      return "Bản ghi trống. Hãy ghi âm lại.";
    case "not_in_progress":
      return "Phiên luyện tập này đã kết thúc, không thể thêm bản ghi.";
    case "conflict":
      return "Bản ghi vừa được lưu ở nơi khác. Hãy thử lại.";
    case "not_found":
      return "Không tìm thấy phiên luyện tập.";
    case "unexpected":
      return "Có lỗi không mong muốn. Hãy thử lại.";
  }
}

/** AI-05: a mock test taken with the AI examiner (spk-live-01 is spk-mock-01). */
export function isExaminerLesson(lessonId: string): boolean {
  return lessonId.startsWith("spk-live-");
}

/** The mock test a lesson id is built from: spk-live-01 → spk-mock-01; anything else unchanged. */
export function mockSlugForLesson(lessonId: string): string {
  return isExaminerLesson(lessonId) ? lessonId.replace(/^spk-live-/, "spk-mock-") : lessonId;
}

export function getPartFromLessonId(lessonId: string): 1 | 2 | 3 | "mock" {
  if (lessonId.startsWith("spk-mock-") || isExaminerLesson(lessonId)) return "mock";
  if (lessonId.startsWith("spk-p2-")) return 2;
  if (lessonId.startsWith("spk-p3-")) return 3;
  return 1;
}

export function getLessonKindLabel(lessonId: string): string {
  const part = getPartFromLessonId(lessonId);
  if (isExaminerLesson(lessonId)) return "Giám khảo AI";
  return part === "mock" ? "Full Speaking Test" : PART_LABELS[part];
}

/** "45 giây", "1 phút 42 giây" */
export function formatDuration(totalSeconds: number | null | undefined): string {
  if (totalSeconds === null || totalSeconds === undefined) return "—";
  const seconds = Math.max(0, Math.round(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes === 0) return `${rest} giây`;
  return rest === 0 ? `${minutes} phút` : `${minutes} phút ${rest} giây`;
}

export function practiceHref(part: 1 | 2 | 3, slug: string): string {
  return `/speaking/part-${part}/${slug}`;
}
