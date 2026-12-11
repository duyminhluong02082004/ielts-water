"use client";

import { useMemo } from "react";
import type { PlacementTest } from "../../lib/api/placementClient";
import type { ListeningSection } from "../../types/listening.types";
import { useSectionPlayback } from "../../lib/listening-exam/useSectionPlayback";
import { countAnswered } from "../../lib/placement/placementLabels";
import { ListeningBlankQuestion } from "../listening-exam/ListeningBlankQuestion";
import { ListeningOptionsQuestion } from "../listening-exam/ListeningOptionsQuestion";
import styles from "./Placement.module.css";

type PlacementListeningProps = {
  part: PlacementTest["listening"];
  answers: Record<string, string>;
  onAnswer: (questionNumber: number, value: string) => void;
  submitting: boolean;
  onFinish: () => void;
};

/** Part 2: the recording plays once, like the real test; the learner answers while it plays and after. */
export function PlacementListening({ part, answers, onAnswer, submitting, onFinish }: PlacementListeningProps) {
  // The shared playback hook speaks the Listening exam's section shape; only audio and script matter here.
  const section = useMemo<ListeningSection>(
    () => ({ id: "placement", sectionNumber: part.sectionNumber, title: part.title, description: null, audioUrl: part.audioUrl, script: part.script, questions: [], transcript: [] }),
    [part],
  );
  const [playback, audioRef] = useSectionPlayback(section);
  const answered = countAnswered(answers);

  return (
    <div>
      <div className={styles.bar}>
        <div>
          <p className={styles.barTitle}>Phần 2 · Listening</p>
          <p className={styles.barSub}>
            Đã trả lời {answered}/{part.questions.length} câu
          </p>
        </div>
      </div>

      <div className={`${styles.card} ${styles.narrow}`}>
        {playback.mode === "audio" ? <audio ref={audioRef} src={part.audioUrl ?? undefined} preload="auto" className="hidden" /> : null}
        <h2 className={styles.cardTitle}>{part.title}</h2>
        <p className={styles.muted}>Bài nghe chỉ phát một lần duy nhất, giống đề thi thật. Hãy đọc lướt các câu hỏi bên dưới trước khi bấm nghe.</p>

        <div className={styles.player} style={{ marginTop: 16 }}>
          {playback.status === "idle" ? (
            <button type="button" className={styles.primary} onClick={playback.playFromStart}>
              ▶ Bắt đầu nghe (chỉ một lần)
            </button>
          ) : null}
          {playback.status === "playing" || playback.status === "paused" ? (
            <span className={styles.status}>
              <span className={styles.pulse} aria-hidden="true" />
              Đang phát…
            </span>
          ) : null}
          {playback.status === "finished" ? <span className={styles.status}>Bài nghe đã kết thúc. Hoàn tất các câu trả lời rồi nộp bài.</span> : null}
          {playback.status === "unsupported" ? (
            <p className={`${styles.notice} ${styles.noticeError}`}>Trình duyệt này không đọc được bài nghe. Hãy thử Chrome hoặc Edge — hoặc bỏ qua phần này, kết quả Listening sẽ thấp.</p>
          ) : null}
        </div>
      </div>

      <div className={styles.narrow} style={{ marginTop: 16 }}>
        {part.questions.map((question) =>
          question.kind === "options" ? (
            <div key={question.questionNumber} style={{ marginTop: 12 }}>
              <ListeningOptionsQuestion
                questionNumber={question.questionNumber}
                questionText={question.prompt}
                options={question.options}
                value={answers[String(question.questionNumber)] ?? ""}
                onChange={(value) => onAnswer(question.questionNumber, value)}
              />
            </div>
          ) : (
            <div key={question.questionNumber} style={{ marginTop: 12 }}>
              <ListeningBlankQuestion
                questionNumber={question.questionNumber}
                prompt={question.prompt}
                value={answers[String(question.questionNumber)] ?? ""}
                onChange={(value) => onAnswer(question.questionNumber, value)}
              />
            </div>
          ),
        )}

        <div className={styles.actions}>
          <button type="button" className={styles.primary} onClick={onFinish} disabled={submitting}>
            {submitting ? "Đang chấm bài…" : "Nộp bài và xem kết quả"}
          </button>
        </div>
      </div>
    </div>
  );
}
