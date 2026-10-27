import type { Metadata } from "next";
import { TutorProfilePage } from "../../../components/tutors/TutorProfilePage";

export const metadata: Metadata = {
  title: "Tutor | IELTS Water",
};

export default async function Page({ params }: { params: Promise<{ tutorId: string }> }) {
  const { tutorId } = await params;
  return <TutorProfilePage id={tutorId} />;
}
