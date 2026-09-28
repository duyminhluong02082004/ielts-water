import { communityCentreEnrolmentListeningDemo } from "./lessons/community-centre-enrolment-demo";

// Automation-first, same rule Reading's registry follows: only data changes
// between lessons, never the page/component code. Adding a second Listening
// lesson is adding a second entry here, not touching ListeningExamPage.
export const listeningLessons = [communityCentreEnrolmentListeningDemo] as const;

export type ListeningLessonData = (typeof listeningLessons)[number];

export function getListeningLessonById(testId: string): ListeningLessonData | null {
  return listeningLessons.find((lesson) => lesson.testId === testId) ?? null;
}

export function getAllListeningLessons(): readonly ListeningLessonData[] {
  return listeningLessons;
}
