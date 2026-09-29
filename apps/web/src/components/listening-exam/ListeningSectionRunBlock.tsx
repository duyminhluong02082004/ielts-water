import type { ListeningSection } from "../../types/listening.types";
import type { AttemptResponse } from "../../types/learning.types";
import { adaptListeningQuestion } from "../../lib/listening-study/listeningContentAdapter";
import { useSectionPlayback } from "../../lib/listening-exam/useSectionPlayback";
import { ListeningAudioPlayer } from "./ListeningAudioPlayer";
import { ListeningTranscriptPanel } from "./ListeningTranscriptPanel";
import { ListeningOptionsQuestion } from "./ListeningOptionsQuestion";
import { ListeningBlankQuestion } from "./ListeningBlankQuestion";

type ListeningSectionRunBlockProps = {
  section: ListeningSection;
  showSectionHeading: boolean;
  answers: Record<number, string>;
  onAnswerChange: (questionNumber: number, value: string) => void;
  submitted: boolean;
  responses: AttemptResponse[] | null;
};

/**
 * One section's player + questions + (post-submit) transcript. Its own
 * component, not inlined in ListeningExamPage, specifically so it can call
 * useSectionPlayback itself — a Mock Test run has up to 4 of these on one
 * page, and each needs its own independent playback hook instance, which
 * only works if each section gets its own component instance (React's rule
 * against calling hooks in a loop/conditionally, satisfied here because the
 * loop is over section *data* producing separate component instances, not
 * separate hook calls in one component).
 */
export function ListeningSectionRunBlock({
  section,
  showSectionHeading,
  answers,
  onAnswerChange,
  submitted,
  responses,
}: ListeningSectionRunBlockProps) {
  const [playback, audioRef] = useSectionPlayback(section);

  return (
    <section className="mt-6">
      {showSectionHeading ? (
        <h2 className="mb-3 text-xl font-black text-slate-900">
          Phần {section.sectionNumber}
          {section.title ? <span className="font-medium text-slate-500"> · {section.title}</span> : null}
        </h2>
      ) : null}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
        <p className="text-xs font-black uppercase tracking-[0.16em] text-slate-400">Bài nghe</p>
        <ListeningAudioPlayer section={section} playback={playback} audioRef={audioRef} />
        <p className="mt-3 text-sm text-slate-500">
          Bạn có thể phát lại nhiều lần khi luyện tập — đề thi thật chỉ phát một lần duy nhất.
        </p>
      </div>

      <div className="mt-6 space-y-3">
        {section.questions.map((question) => {
          const normalized = adaptListeningQuestion(question);
          const response = responses?.find((candidate) => candidate.questionId === question.questionNumber);
          const value = answers[question.questionNumber] ?? "";

          return (
            <div key={question.id}>
              {normalized.kind === "options" ? (
                <ListeningOptionsQuestion
                  questionNumber={normalized.questionNumber}
                  questionText={normalized.questionText}
                  options={normalized.options}
                  value={value}
                  onChange={(next) => onAnswerChange(question.questionNumber, next)}
                  disabled={submitted}
                />
              ) : (
                <ListeningBlankQuestion
                  questionNumber={normalized.questionNumber}
                  prompt={normalized.prompt}
                  value={value}
                  onChange={(next) => onAnswerChange(question.questionNumber, next)}
                  disabled={submitted}
                />
              )}

              {submitted ? (
                <div
                  className={`mt-1 rounded-xl px-4 py-3 text-sm leading-6 ${
                    response?.isCorrect ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"
                  }`}
                >
                  <p className="font-bold">
                    {response?.isCorrect ? "Đúng" : `Sai — đáp án đúng: ${normalized.correctAnswer}`}
                  </p>
                  <p className="mt-0.5">{normalized.explanation}</p>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {submitted ? (
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
          <p className="text-xs font-black uppercase tracking-[0.16em] text-slate-400">Lời thoại đầy đủ</p>
          <div className="mt-3">
            <ListeningTranscriptPanel section={section} playback={playback} />
          </div>
        </div>
      ) : null}
    </section>
  );
}
