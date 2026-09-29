// Listening — deliberately minimal, first-pass types. Mirrors the shape of
// reading.types.ts's ReadingLesson/ReadingQuestion just enough to prove the
// pipeline (script -> browser TTS audio -> question UI -> score) end to end
// for one demo lesson. Left out on purpose, all still owned by Reading only
// today: paragraph/passage-map/study-mode fields, annotations, vocabulary
// integration, Language Help. Add them here if and when Listening actually
// grows a Study Mode of its own — this file should not grow ahead of a real
// feature needing it.

export type ListeningQuestionType = "MULTIPLE_CHOICE" | "SHORT_ANSWER";

export type ListeningRendererType = "SELECT" | "TEXT_INPUT";

export type ListeningQuestion = {
  id: number;
  questionNumber: number;
  questionType: ListeningQuestionType;
  rendererType: ListeningRendererType;
  questionText: string;
  options?: string[];
  correctAnswer: string;
  explanationVi: string;
};

// One line of the audio script. `speaker` is optional — a monologue
// (Section 2/4 style) has none; a conversation (Section 1/3 style) names
// who's talking so the transcript reads clearly once revealed after
// submit.
export type ListeningScriptLine = {
  speaker?: string;
  text: string;
};

export type ListeningLessonStatus = "PUBLISHED";

export type ListeningLesson = {
  testId: string;
  title: string;
  subtitle: string;
  examType: "IELTS";
  skill: "LISTENING";
  status: ListeningLessonStatus;
  estimatedTimeMinutes: number;
  // The exam page's hard countdown — when it reaches 0 the attempt is
  // auto-submitted, same as a real IELTS section ending. Per lesson, not a
  // shared constant, so a longer future lesson (more questions, a longer
  // script) isn't stuck with a 7-question lesson's limit.
  timeLimitMinutes: number;
  topic?: string;
  difficulty?: string;
  source?: string;
  script: ListeningScriptLine[];
  questions: ListeningQuestion[];
};
