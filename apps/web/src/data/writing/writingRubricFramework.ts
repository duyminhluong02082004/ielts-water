import type {
  WritingCriterionFramework,
  WritingRubricFramework,
} from "../../types/writing.types";

// WRT-01 §6.2 — the generic layer of "rubric as framework", shipped once per
// task type. The four public IELTS criteria used as a lens the learner reads
// their own essay through, never as a scale. Three layers per criterion:
//
//   examinerLooksFor   what the criterion means, in plain Vietnamese
//   selfCheckQuestions yes/no questions answerable by re-reading the essay
//   bandDistinctions   what separates 5 / 6 / 7 as observable features
//
// §6.4 is the rule: nothing here assigns a number, says "you failed", or
// dresses an objective signal (WRT-05) as a verdict. Questions ask; they do
// not judge. Every string is learner-facing and Vietnamese.

// ---------------------------------------------------------------------------
// Shared across both tasks. Kept as functions so Task 1 and Task 2 can each
// hand the criterion its own self-check questions — Task 1 checks trend
// language, Task 2 checks argument language, and the examiner's lens differs.
// ---------------------------------------------------------------------------

function coherenceCohesion(
  selfCheckQuestions: string[],
): WritingCriterionFramework {
  return {
    id: "COHERENCE_COHESION",
    name: "Coherence and Cohesion",
    nameVi: "Mạch lạc và liên kết",
    examinerLooksFor:
      "Người đọc có theo được mạch ý mà không phải đọc lại không? Mỗi đoạn có một ý chính rõ ràng, các đoạn nối nhau theo một trật tự có lý, và các từ nối (however, therefore, in addition…) được dùng đúng chỗ — không thiếu, không thừa, không máy móc.",
    selfCheckQuestions,
    bandDistinctions:
      "Ở mức thấp, bài có chia đoạn nhưng ý trong đoạn lộn xộn, từ nối bị lặp hoặc dùng sai, người đọc phải tự đoán mạch. Ở mức khá, bài có tiến triển rõ từ đầu đến cuối, từ nối dùng được nhưng đôi chỗ còn máy móc, việc chia đoạn chưa hoàn toàn hợp lý. Ở mức tốt, mỗi đoạn xoay quanh đúng một ý trung tâm, mạch ý đi tự nhiên, từ nối đa dạng và gần như không lộ — người đọc không nhận ra chúng.",
  };
}

function lexicalResource(
  selfCheckQuestions: string[],
): WritingCriterionFramework {
  return {
    id: "LEXICAL_RESOURCE",
    name: "Lexical Resource",
    nameVi: "Vốn từ vựng",
    examinerLooksFor:
      "Từ vựng có đủ rộng để nói đúng điều muốn nói không, và có được dùng đúng cách không? Giám khảo để ý cả ba thứ: bạn có tránh lặp một từ quá nhiều lần, bạn có dùng được những từ ít phổ biến hơn một cách tự nhiên, và bạn có kiểm soát được lỗi chính tả và cách kết hợp từ (collocation).",
    selfCheckQuestions,
    bandDistinctions:
      "Ở mức thấp, vốn từ đủ để diễn đạt nhưng hạn chế, lặp nhiều, và lỗi dùng từ khiến người đọc khó hiểu. Ở mức khá, vốn từ đủ cho đề bài, có thử dùng từ ít phổ biến nhưng đôi khi chưa chính xác, lỗi có nhưng không cản trở việc hiểu. Ở mức tốt, từ vựng đủ linh hoạt để nói chính xác điều muốn nói, có dùng từ ít phổ biến với ý thức về văn phong và collocation, lỗi chỉ thỉnh thoảng.",
  };
}

function grammaticalRangeAccuracy(
  selfCheckQuestions: string[],
): WritingCriterionFramework {
  return {
    id: "GRAMMATICAL_RANGE_ACCURACY",
    name: "Grammatical Range and Accuracy",
    nameVi: "Ngữ pháp: đa dạng và chính xác",
    examinerLooksFor:
      "Hai chuyện tách biệt. Đa dạng: bài có dùng nhiều kiểu câu khác nhau không — câu đơn, câu ghép, mệnh đề quan hệ, câu điều kiện — hay toàn một kiểu? Chính xác: những câu đó có đúng ngữ pháp không? Một bài toàn câu đơn không lỗi và một bài toàn câu phức đầy lỗi đều không cao. Giám khảo tìm sự cân bằng: cấu trúc đa dạng và phần lớn câu không có lỗi.",
    selfCheckQuestions,
    bandDistinctions:
      "Ở mức thấp, bài dùng ít kiểu câu, có thử câu phức nhưng thường sai, lỗi xuất hiện thường xuyên và đôi khi gây khó hiểu. Ở mức khá, bài trộn được câu đơn và câu phức, có lỗi nhưng hiếm khi làm giảm khả năng hiểu. Ở mức tốt, bài dùng nhiều cấu trúc phức khác nhau, phần lớn câu không có lỗi, kiểm soát ngữ pháp và dấu câu tốt.",
  };
}

// ---------------------------------------------------------------------------
// Task 2
// ---------------------------------------------------------------------------

const TASK_2_TASK_RESPONSE: WritingCriterionFramework = {
  id: "TASK_RESPONSE",
  name: "Task Response",
  nameVi: "Trả lời đúng và đủ đề bài",
  examinerLooksFor:
    "Bài có trả lời đúng câu hỏi được đặt ra không — toàn bộ câu hỏi, không phải một phần? Quan điểm của bạn có rõ ràng ngay từ đầu và giữ nguyên tới cuối không? Mỗi ý đưa ra có được giải thích và có ví dụ đủ để thuyết phục, hay chỉ nêu rồi bỏ đó? Đây là tiêu chí mà nhiều bài viết tốt về ngôn ngữ vẫn mất điểm nhất — vì viết hay nhưng lạc đề, hoặc quên một vế của câu hỏi.",
  selfCheckQuestions: [
    "Bạn có đọc lại đề và đối chiếu: bài đã trả lời đủ mọi vế của câu hỏi chưa?",
    "Quan điểm của bạn có được nêu rõ ngay ở mở bài không?",
    "Quan điểm đó có giữ nguyên tới kết bài, hay giữa chừng bạn đổi ý mà không nói?",
    "Mỗi ý chính có ít nhất một lời giải thích và một ví dụ cụ thể không?",
    "Có đoạn nào bạn viết chỉ vì nghĩ ra, chứ không thực sự trả lời đề không?",
  ],
  bandDistinctions:
    "Ở mức thấp, bài chỉ trả lời một phần đề, quan điểm không rõ hoặc không nhất quán, ý nêu ra nhưng thiếu phát triển. Ở mức khá, bài đã chạm tới mọi vế của đề dù có vế còn sơ sài, quan điểm rõ nhưng kết luận có thể lặp lại hoặc mơ hồ. Ở mức tốt, bài trả lời đủ mọi vế, quan điểm rõ và nhất quán suốt bài, các ý được mở rộng và có dẫn chứng — dù đôi khi hơi khái quát hoá.",
};

export const TASK_2_RUBRIC: WritingRubricFramework = {
  task: 2,
  criteria: [
    TASK_2_TASK_RESPONSE,
    coherenceCohesion([
      "Mỗi đoạn thân bài có đúng một ý chính không — hay hai ba ý chen nhau?",
      "Câu đầu mỗi đoạn có cho người đọc biết đoạn đó nói về gì không?",
      "Thứ tự các đoạn có lý do không, hay đảo chỗ cũng không sao?",
      "Bạn có dùng từ nối nào hơn ba lần không? Có chỗ nào từ nối bị dùng chỉ để có từ nối không?",
      "Mở bài và kết bài có thực sự mở và kết, hay chỉ lặp lại đề?",
    ]),
    lexicalResource([
      "Có từ nào bạn dùng lặp lại quá ba lần trong bài không? Có thay được bằng từ khác không?",
      "Có từ nào bạn không chắc nghĩa hoặc không chắc cách dùng, nhưng vẫn viết vào không?",
      "Bạn có chép nguyên câu chữ trong đề vào bài không? Diễn đạt lại được không?",
      "Có cụm từ nào bạn ghép hai từ với nhau theo kiểu tiếng Việt, mà tiếng Anh không ghép như vậy không?",
    ]),
    grammaticalRangeAccuracy([
      "Bạn có câu nào dài hơn ba dòng không? Đọc lại câu đó — có hiểu ngay không?",
      "Đếm thử: bài có bao nhiêu câu đơn liên tiếp? Có chỗ nào ghép được thành câu phức không?",
      "Có câu nào bạn viết mà không chắc đúng thì (tense) không?",
      "Chủ ngữ và động từ trong các câu dài có khớp số ít / số nhiều không?",
      "Dấu phẩy và dấu chấm có đúng chỗ, hay có câu nào chạy dài mà không ngắt?",
    ]),
  ],
};

// ---------------------------------------------------------------------------
// Task 1 Academic
// ---------------------------------------------------------------------------

const TASK_1_TASK_ACHIEVEMENT: WritingCriterionFramework = {
  id: "TASK_ACHIEVEMENT",
  name: "Task Achievement",
  nameVi: "Hoàn thành yêu cầu đề bài",
  examinerLooksFor:
    "Bài có mô tả đúng những gì biểu đồ thể hiện không, và có chọn được điểm quan trọng để nói không? Giám khảo tìm ba thứ: một câu tổng quan (overview) nêu xu hướng chính, các đặc điểm nổi bật được chỉ ra và so sánh, và số liệu được trích chính xác để minh hoạ. Bài liệt kê mọi con số mà không có tổng quan, hoặc bài chỉ có tổng quan mà không có số liệu, đều thiếu.",
  selfCheckQuestions: [
    "Bài có một câu tổng quan (overview) nêu xu hướng hoặc điểm nổi bật chính không?",
    "Bạn có nêu được hai đến ba đặc điểm quan trọng nhất của dữ liệu — hay liệt kê tất cả?",
    "Mỗi đặc điểm bạn nêu có kèm số liệu cụ thể từ biểu đồ không?",
    "Bạn có so sánh giữa các nhóm hoặc các mốc thời gian, hay chỉ mô tả từng cái riêng lẻ?",
    "Có chỗ nào bạn đưa ý kiến cá nhân hoặc giải thích nguyên nhân không? (Task 1 không yêu cầu điều đó.)",
  ],
  bandDistinctions:
    "Ở mức thấp, bài mô tả được dữ liệu nhưng thiếu tổng quan hoặc bỏ sót đặc điểm chính, có thể liệt kê máy móc, số liệu thiếu hoặc sai. Ở mức khá, bài đáp ứng yêu cầu, có tổng quan, đã nêu đặc điểm chính nhưng chưa đủ sâu, đôi chỗ có chi tiết không cần thiết hoặc chưa chính xác. Ở mức tốt, bài có tổng quan rõ về xu hướng chính, chọn đúng và làm nổi bật các đặc điểm quan trọng, số liệu chính xác — dù vẫn có thể mở rộng thêm.",
};

export const TASK_1_RUBRIC: WritingRubricFramework = {
  task: 1,
  criteria: [
    TASK_1_TASK_ACHIEVEMENT,
    coherenceCohesion([
      "Bài có chia thành các đoạn rõ ràng: giới thiệu, tổng quan, và một hoặc hai đoạn chi tiết không?",
      "Các đặc điểm được nhóm theo một logic (theo nhóm, theo thời gian, theo xu hướng) hay nói lung tung?",
      "Bạn có dùng từ nối so sánh (while, whereas, in contrast, similarly) để liên kết các số liệu không?",
      "Có câu nào đứng một mình, không liên quan tới câu trước và câu sau không?",
    ]),
    lexicalResource([
      "Bạn có dùng ít nhất ba cách khác nhau để nói 'tăng' và 'giảm' không?",
      "Bạn có chép nguyên câu mô tả trong đề vào mở bài không? Diễn đạt lại được không?",
      "Từ chỉ mức độ (slightly, significantly, dramatically, steadily) có được dùng đúng với độ lớn của thay đổi không?",
      "Có từ nào bạn dùng lặp lại quá ba lần không?",
    ]),
    grammaticalRangeAccuracy([
      "Thì (tense) trong bài có khớp với thời gian của dữ liệu không — quá khứ cho số liệu quá khứ, hiện tại cho bảng không có mốc thời gian?",
      "Bạn có dùng được cả hai dạng: 'X increased to Y' và 'there was an increase in X' không?",
      "Có câu nào so sánh (higher than, twice as many as) bị thiếu vế hoặc sai cấu trúc không?",
      "Chủ ngữ và động từ có khớp số ít / số nhiều không, nhất là với 'the number of' và 'the percentage of'?",
    ]),
  ],
};

export function getWritingRubricForTask(task: 1 | 2): WritingRubricFramework {
  return task === 1 ? TASK_1_RUBRIC : TASK_2_RUBRIC;
}
