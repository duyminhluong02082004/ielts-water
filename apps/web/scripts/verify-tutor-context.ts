// RD-TUT-01: when the AI tutor shows, and which page context it gets.
//
//   cd apps/web && npm run verify:tutor-context

import { isReadingNavigatorPage, isReadingPracticePath, isTutorHidden, pageContextFromPath } from "../src/components/tutor/tutorContext";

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

check("encoded slug is decoded", pageContextFromPath("/reading/a%20b/exam", q("mode=practice"))?.lessonSlug === "a b");
let malformed: unknown = "unset";
try {
  malformed = pageContextFromPath("/reading/%E0%A4/exam", q("mode=practice"));
} catch {
  malformed = "threw";
}
check("malformed escape gives null, no throw", malformed === null);
check("malformed escape on study route gives null", pageContextFromPath("/reading/%E0%A4/study") === null);
check("extra path segment stays hidden", isTutorHidden("/reading/x/exam/foo", q("mode=practice")));
// Missing/uppercase mode stays hidden on purpose, though the page treats it as practice.
check("uppercase mode stays hidden", isTutorHidden(exam, q("mode=PRACTICE")));
check("practice with minutes and scope shows", !isTutorHidden(exam, q("mode=practice&minutes=20&scope=passage-1")));
check("isReadingPracticePath false for mode=exam", !isReadingPracticePath(exam, q("mode=exam")));

const attempt = "/reading/demo-lesson/attempts/a1";
check("navigator page: review route", isReadingNavigatorPage(attempt));
check("navigator page: review route trailing slash", isReadingNavigatorPage(attempt + "/"));
check("navigator page: practice", isReadingNavigatorPage(exam, q("mode=practice")));
check("navigator page: timed exam false", !isReadingNavigatorPage(exam, q("mode=exam")));
check("navigator page: exam without mode false", !isReadingNavigatorPage(exam));
check("navigator page: study false", !isReadingNavigatorPage("/reading/demo-lesson/study"));
check("navigator page: attempts list false", !isReadingNavigatorPage("/reading/demo-lesson/attempts"));
check("navigator page: extra segment false", !isReadingNavigatorPage(attempt + "/x"));
check("navigator page: other skill false", !isReadingNavigatorPage("/writing/x/attempts/a1"));
check("navigator page: malformed encoding safe", !isReadingNavigatorPage("/reading/%E0%A4/study"));
check("review route still shown", !isTutorHidden(attempt));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
