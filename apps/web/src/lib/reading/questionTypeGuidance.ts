import type { ReadingQuestionType } from "../../types/reading.types";

// Question-Type Guidance (Task 09, Layer 1 only — see the Task 09 audit's
// four-layer taxonomy). Generic, deterministic, authored ONCE per canonical
// ReadingQuestionType and reused by every lesson. Every entry here must stay
// independent of any lesson, question, answer, paragraph, or evidence — it
// explains how the TASK TYPE works, never what a specific question is
// asking. This is the entire safety boundary for this file: nothing in
// here may be authored, edited, or generated with a specific question in
// mind. Question-specific wording/search-direction help (Layers 2-3) is
// explicitly deferred — see the Task 09 final report.
//
// Free everywhere it is shown (Practice, immediate/historical Review) and
// never charged against Practice Assist Credits — see
// QuestionTypeGuidanceDisclosure, which never touches practiceAssistEconomy.
export type QuestionTypeGuidanceEntry = {
  titleEn: string;
  titleVi: string;
  bodyEn: string;
  bodyVi: string;
};

const QUESTION_TYPE_GUIDANCE: Record<ReadingQuestionType, QuestionTypeGuidanceEntry> = {
  TRUE_FALSE_NOT_GIVEN: {
    titleEn: "How True / False / Not Given works",
    titleVi: "Cách làm dạng True / False / Not Given",
    bodyEn:
      "TRUE means the statement agrees with the passage. FALSE means the passage contradicts it. NOT GIVEN means the passage does not provide enough information to decide either way. Judge each statement only against the passage — do not use outside knowledge, and do not choose NOT GIVEN just because a statement feels unfamiliar.",
    bodyVi:
      "TRUE nghĩa là câu này đúng với thông tin trong bài. FALSE nghĩa là bài đọc phủ định câu này. NOT GIVEN nghĩa là bài đọc không đủ thông tin để khẳng định đúng hay sai. Chỉ đánh giá dựa trên nội dung bài đọc — không dùng kiến thức bên ngoài, và đừng chọn NOT GIVEN chỉ vì câu đó nghe lạ.",
  },
  YES_NO_NOT_GIVEN: {
    titleEn: "How Yes / No / Not Given works",
    titleVi: "Cách làm dạng Yes / No / Not Given",
    bodyEn:
      "This type asks whether a statement matches the writer's claims, opinions, or views — not plain facts. YES means the statement agrees with what the writer thinks. NO means it contradicts the writer's view. NOT GIVEN means the writer never expresses a view on it. Focus on the writer's stance, not just whether the topic is mentioned.",
    bodyVi:
      "Dạng này hỏi câu đã cho có khớp với quan điểm, ý kiến của tác giả hay không — chứ không phải sự thật đơn thuần. YES nghĩa là khớp với quan điểm tác giả. NO nghĩa là trái với quan điểm tác giả. NOT GIVEN nghĩa là tác giả không nêu quan điểm về việc này. Hãy tập trung vào lập trường của tác giả, không chỉ việc chủ đề có được nhắc tới hay không.",
  },
  MULTIPLE_CHOICE: {
    titleEn: "How Multiple Choice works",
    titleVi: "Cách làm dạng Multiple Choice",
    bodyEn:
      "Read the question stem carefully before looking at the options — it tells you exactly what to look for. Compare every option against the passage rather than picking the first one that sounds familiar. Choose only the option the passage actually supports.",
    bodyVi:
      "Đọc kỹ phần thân câu hỏi trước khi xem các lựa chọn — phần này cho biết chính xác bạn cần tìm gì. So sánh từng lựa chọn với nội dung bài đọc thay vì chọn ngay phương án nghe quen thuộc đầu tiên. Chỉ chọn phương án thực sự được bài đọc xác nhận.",
  },
  MULTIPLE_SELECTION: {
    titleEn: "How Multiple Selection works",
    titleVi: "Cách làm dạng chọn nhiều đáp án",
    bodyEn:
      "Select exactly the number of options the instruction asks for — no more, no less. Each option you choose must independently be supported by the passage; do not select one option just because it seems to pair naturally with another.",
    bodyVi:
      "Chọn đúng số lượng đáp án mà hướng dẫn yêu cầu — không thừa, không thiếu. Mỗi đáp án được chọn phải tự nó được bài đọc xác nhận; đừng chọn một đáp án chỉ vì nó có vẻ đi cùng một đáp án khác.",
  },
  MATCHING_HEADINGS: {
    titleEn: "How Matching Headings works",
    titleVi: "Cách làm dạng Matching Headings",
    bodyEn:
      "Match each heading to the paragraph's overall purpose or main idea — not to a single repeated keyword. A paragraph can mention several things; the right heading is the one that captures what the whole paragraph is doing. There are usually more headings than paragraphs, so not every heading will be used.",
    bodyVi:
      "Ghép mỗi tiêu đề với mục đích chính hoặc ý chính của cả đoạn văn — không phải với một từ khóa lặp lại. Một đoạn có thể nhắc đến nhiều nội dung; tiêu đề đúng là tiêu đề bao quát được toàn bộ đoạn đó. Thường số tiêu đề nhiều hơn số đoạn văn, nên sẽ có tiêu đề không được dùng đến.",
  },
  MATCHING_INFORMATION: {
    titleEn: "How Matching Information works",
    titleVi: "Cách làm dạng Matching Information",
    bodyEn:
      "For each statement, find which paragraph contains that specific piece of information. Unless the instruction says otherwise, a paragraph may be used more than once, and not every paragraph necessarily contains an answer.",
    bodyVi:
      "Với mỗi câu, hãy tìm đoạn văn nào chứa đúng thông tin đó. Trừ khi hướng dẫn nói khác, một đoạn văn có thể được dùng làm đáp án nhiều lần, và không phải đoạn nào cũng chắc chắn chứa đáp án.",
  },
  MATCHING_FEATURES: {
    titleEn: "How Matching Features works",
    titleVi: "Cách làm dạng Matching Features",
    bodyEn:
      "Match each statement to the person, theory, date, or category it belongs to from the list given. Read the whole list of features first so you know what kinds of things you are matching against before searching the passage.",
    bodyVi:
      "Ghép mỗi câu với đúng người, học thuyết, mốc thời gian hoặc danh mục tương ứng trong danh sách cho sẵn. Hãy đọc qua toàn bộ danh sách trước để biết mình đang ghép với những đối tượng nào trước khi tìm trong bài đọc.",
  },
  MATCHING_SENTENCE_ENDINGS: {
    titleEn: "How Matching Sentence Endings works",
    titleVi: "Cách làm dạng Matching Sentence Endings",
    bodyEn:
      "Combine each sentence beginning with the ending that makes the completed sentence both grammatically correct and logically supported by the passage. A grammatically possible ending is not automatically the right one — it also has to match the meaning in the passage.",
    bodyVi:
      "Ghép phần đầu câu với phần kết thúc sao cho câu hoàn chỉnh vừa đúng ngữ pháp vừa đúng nội dung theo bài đọc. Một phần kết thúc đúng ngữ pháp chưa chắc là đáp án đúng — nó còn phải khớp với ý nghĩa trong bài.",
  },
  SENTENCE_COMPLETION: {
    titleEn: "How Sentence Completion works",
    titleVi: "Cách làm dạng Sentence Completion",
    bodyEn:
      "Fill each gap within the stated word/number limit. Where the instruction requires words from the passage, copy them exactly rather than rewording them, and check that your completed sentence still reads grammatically.",
    bodyVi:
      "Điền vào chỗ trống trong đúng giới hạn số từ/số được quy định. Khi hướng dẫn yêu cầu lấy từ trong bài, hãy chép chính xác chứ không diễn đạt lại, và kiểm tra câu sau khi điền vẫn đúng ngữ pháp.",
  },
  NOTE_COMPLETION: {
    titleEn: "How Note Completion works",
    titleVi: "Cách làm dạng Note Completion",
    bodyEn:
      "The notes summarise the passage in short form — use the heading/structure of the notes to know which part of the passage to focus on. Fill each gap within the stated word/number limit, copying wording from the passage where required.",
    bodyVi:
      "Phần ghi chú tóm tắt bài đọc ở dạng ngắn gọn — dựa vào tiêu đề/cấu trúc của ghi chú để biết nên tập trung vào phần nào của bài. Điền vào chỗ trống trong đúng giới hạn số từ/số, chép đúng từ trong bài khi được yêu cầu.",
  },
  SUMMARY_COMPLETION: {
    titleEn: "How Summary Completion works",
    titleVi: "Cách làm dạng Summary Completion",
    bodyEn:
      "The summary restates part of the passage in a different structure or order. Read the whole summary first to understand its overall flow, then fill each gap within the stated word/number limit so the completed summary is grammatically sensible.",
    bodyVi:
      "Đoạn tóm tắt trình bày lại một phần của bài đọc theo cấu trúc hoặc trình tự khác. Hãy đọc toàn bộ đoạn tóm tắt trước để nắm mạch ý, sau đó điền vào chỗ trống trong đúng giới hạn số từ/số sao cho đoạn văn hoàn chỉnh vẫn đúng ngữ pháp.",
  },
  TABLE_COMPLETION: {
    titleEn: "How Table Completion works",
    titleVi: "Cách làm dạng Table Completion",
    bodyEn:
      "Use the table's column and row headings to understand what kind of information belongs in each gap before searching the passage. Fill each gap within the stated word/number limit.",
    bodyVi:
      "Dựa vào tiêu đề cột và hàng của bảng để hiểu mỗi chỗ trống cần loại thông tin gì trước khi tìm trong bài đọc. Điền vào chỗ trống trong đúng giới hạn số từ/số.",
  },
  FLOW_CHART_COMPLETION: {
    titleEn: "How Flow-Chart Completion works",
    titleVi: "Cách làm dạng Flow-Chart Completion",
    bodyEn:
      "The chart lays out a process or sequence of steps in order. Follow the steps in the order shown — the order of the chart usually matches the order the passage describes the process. Fill each gap within the stated word/number limit.",
    bodyVi:
      "Sơ đồ trình bày một quy trình hoặc chuỗi bước theo thứ tự. Hãy theo đúng thứ tự các bước trong sơ đồ — thứ tự này thường khớp với thứ tự bài đọc mô tả quy trình. Điền vào chỗ trống trong đúng giới hạn số từ/số.",
  },
  DIAGRAM_LABELING: {
    titleEn: "How Diagram Labeling works",
    titleVi: "Cách làm dạng Diagram Labeling",
    bodyEn:
      "Each label refers to one part of the diagram. Work through the labels in order and fill each one within the stated word/number limit, using wording the passage actually supports.",
    bodyVi:
      "Mỗi nhãn tương ứng với một bộ phận trên sơ đồ. Hãy làm lần lượt theo thứ tự các nhãn và điền vào đúng giới hạn số từ/số, dùng đúng từ ngữ được bài đọc xác nhận.",
  },
  SHORT_ANSWER: {
    titleEn: "How Short Answer works",
    titleVi: "Cách làm dạng Short Answer",
    bodyEn:
      "Answer exactly what the question asks — no more. Keep your answer within the stated word/number limit, and use wording the passage actually supports rather than your own paraphrase.",
    bodyVi:
      "Trả lời đúng những gì câu hỏi yêu cầu — không thêm ý ngoài lề. Giữ đáp án trong đúng giới hạn số từ/số, và dùng từ ngữ được bài đọc xác nhận thay vì tự diễn đạt lại.",
  },
};

// Always defined for every currently canonical type (verified by the
// Record<ReadingQuestionType, ...> above — a missing key is a compile
// error, not a runtime gap). The optional return type exists so any
// future ReadingQuestionType added without a matching entry degrades
// gracefully — QuestionTypeGuidanceDisclosure simply renders nothing —
// rather than throwing, matching the graceful-degradation policy the
// rest of Reading's optional content already follows (Teacher Lexicon,
// Sentence Help).
export function getQuestionTypeGuidance(
  questionType: ReadingQuestionType,
): QuestionTypeGuidanceEntry | undefined {
  return QUESTION_TYPE_GUIDANCE[questionType];
}
