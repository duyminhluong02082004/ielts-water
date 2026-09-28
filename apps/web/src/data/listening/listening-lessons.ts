import { communityCentreEnrolmentListeningDemo } from "./lessons/community-centre-enrolment-demo";
import { riversideParkVisitorCentreListeningDemo } from "./lessons/riverside-park-visitor-centre-demo";
import { researchPresentationPlanningListeningDemo } from "./lessons/research-presentation-planning-demo";
import { urbanBeekeepingLectureListeningDemo } from "./lessons/urban-beekeeping-lecture-demo";

// Automation-first, same rule Reading's registry follows: only data changes
// between lessons, never the page/component code. Adding a lesson is adding
// an entry here, not touching ListeningExamPage. One demo per IELTS
// Listening section style (1: transactional call, 2: public-facility
// monologue, 3: academic conversation, 4: academic lecture).
export const listeningLessons = [
  communityCentreEnrolmentListeningDemo,
  riversideParkVisitorCentreListeningDemo,
  researchPresentationPlanningListeningDemo,
  urbanBeekeepingLectureListeningDemo,
] as const;

export type ListeningLessonData = (typeof listeningLessons)[number];

export function getListeningLessonById(testId: string): ListeningLessonData | null {
  return listeningLessons.find((lesson) => lesson.testId === testId) ?? null;
}

export function getAllListeningLessons(): readonly ListeningLessonData[] {
  return listeningLessons;
}
