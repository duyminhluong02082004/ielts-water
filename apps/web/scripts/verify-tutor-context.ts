// RD-TUT-01: when the AI tutor shows, and which page context it gets.
//
//   cd apps/web && npm run verify:tutor-context

import { isReadingPracticePath, isTutorHidden, pageContextFromPath } from "../src/components/tutor/tutorContext";

let pass = 0;
let fail = 0;

function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    pass += 1;
    console.log(`  ok    ${name}`);
  } else {
    fail += 1;
    console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

const q = (query: string) => new URLSearchParams(query);
const exam = "/reading/demo-lesson/exam";

check("practice shows the tutor", !isTutorHidden(exam, q("mode=practice&scope=full")));
check("exam (timed) stays hidden", isTutorHidden(exam, q("mode=exam&scope=full")));
check("missing mode stays hidden", isTutorHidden(exam, q("scope=full")));
check("no query at all stays hidden", isTutorHidden(exam));
check("null query stays hidden", isTutorHidden(exam, null));
check("study mode on the exam route stays hidden", isTutorHidden(exam, q("mode=study")));
check("unknown mode stays hidden", isTutorHidden(exam, q("mode=Practice2")));
check("practice query on a trailing-slash route shows", !isTutorHidden(`${exam}/`, q("mode=practice")));

check("practice context is the lesson only", JSON.stringify(pageContextFromPath(exam, q("mode=practice"))) === JSON.stringify({ skill: "READING", lessonSlug: "demo-lesson" }));
check("practice context never carries an attempt", !pageContextFromPath(exam, q("mode=practice&attemptRef=x"))?.attemptRef);
check("exam has no page context", pageContextFromPath(exam, q("mode=exam")) === null);
check("missing mode has no page context", pageContextFromPath(exam) === null);

check("listening exam still hidden", isTutorHidden("/listening/t1/exam", q("mode=practice")));
check("listening mock-test still hidden", isTutorHidden("/listening/t1/mock-test", q("mode=practice")));
check("writing editor still hidden", isTutorHidden("/writing/task-1", q("mode=practice")));
check("speaking part still hidden", isTutorHidden("/speaking/part-1/topic", q("mode=practice")));
check("reading study page still shows", !isTutorHidden("/reading/demo-lesson/study"));
check("reading attempt page still shows with attempt", JSON.stringify(pageContextFromPath("/reading/demo-lesson/attempts/a1")) === JSON.stringify({ skill: "READING", lessonSlug: "demo-lesson", attemptRef: "a1" }));
check("home shows", !isTutorHidden("/"));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
