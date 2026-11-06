/**
 * QA-06 — the written content of the demo: people, essays, vocabulary and
 * community posts. Data only; demo-setup.ts decides how it reaches the
 * database. Everything here is plainly sample material for the demo
 * environment, and none of it is ever written to a real database.
 */

export type DemoSkill = "READING" | "LISTENING" | "WRITING" | "SPEAKING";

export type DemoPerson = {
  key: "learner" | "learner2" | "admin" | "tutorWriting" | "tutorSpeaking" | "tutorAllround" | "applicant";
  email: string;
  displayName: string;
  initials: string;
  role: "LEARNER" | "ADMIN";
  /** Account created this many days ago. */
  joinedDaysAgo: number;
  avatar: { top: [number, number, number]; bottom: [number, number, number] };
};

export const PEOPLE: DemoPerson[] = [
  { key: "learner", email: "demo.hocvien@example.test", displayName: "Minh Anh (demo)", initials: "MA", role: "LEARNER", joinedDaysAgo: 40, avatar: { top: [56, 189, 248], bottom: [14, 116, 144] } },
  { key: "learner2", email: "demo.hocvien2@example.test", displayName: "Quốc Bảo (demo)", initials: "QB", role: "LEARNER", joinedDaysAgo: 30, avatar: { top: [251, 146, 60], bottom: [194, 65, 12] } },
  { key: "admin", email: "demo.admin@example.test", displayName: "Quản trị viên (demo)", initials: "AD", role: "ADMIN", joinedDaysAgo: 60, avatar: { top: [100, 116, 139], bottom: [30, 41, 59] } },
  { key: "tutorWriting", email: "demo.tutor.thuha@example.test", displayName: "Cô Thu Hà (demo)", initials: "TH", role: "LEARNER", joinedDaysAgo: 55, avatar: { top: [244, 114, 182], bottom: [157, 23, 77] } },
  { key: "tutorSpeaking", email: "demo.tutor.ducminh@example.test", displayName: "Thầy Đức Minh (demo)", initials: "DM", role: "LEARNER", joinedDaysAgo: 50, avatar: { top: [52, 211, 153], bottom: [4, 120, 87] } },
  { key: "tutorAllround", email: "demo.tutor.hailinh@example.test", displayName: "Cô Hải Linh (demo)", initials: "HL", role: "LEARNER", joinedDaysAgo: 45, avatar: { top: [167, 139, 250], bottom: [91, 33, 182] } },
  { key: "applicant", email: "demo.ungvien@example.test", displayName: "Ngọc Lan (demo)", initials: "NL", role: "LEARNER", joinedDaysAgo: 6, avatar: { top: [250, 204, 21], bottom: [161, 98, 7] } },
];

export type DemoTutor = {
  key: DemoPerson["key"];
  headline: string;
  bio: string;
  specialties: DemoSkill[];
  ieltsOverall: number;
  teachingYears: number;
  hourlyRateVnd: number;
  /** Monday-based weekday (0-6), local start minute of the day, length in minutes. */
  availability: { weekday: number; startMinute: number; durationMinutes: number }[];
};

const hour = (h: number) => h * 60;

export const TUTORS: DemoTutor[] = [
  {
    key: "tutorWriting",
    headline: "Chấm và sửa Writing Task 1 và 2, mục tiêu band 6.5 trở lên",
    bio: "Mình đã dạy IELTS được 7 năm, tập trung vào Writing và Reading. Trong mỗi buổi học mình đọc bài viết của bạn trước, chỉ ra 2 đến 3 lỗi lặp lại nhiều nhất, rồi cùng bạn viết lại đoạn đó. Mình ưu tiên cách làm đơn giản, đủ ý, đúng tiêu chí chấm điểm, không bắt học thuộc mẫu câu dài.",
    specialties: ["WRITING", "READING"],
    ieltsOverall: 8,
    teachingYears: 7,
    hourlyRateVnd: 350_000,
    availability: [
      { weekday: 0, startMinute: hour(19), durationMinutes: 60 },
      { weekday: 2, startMinute: hour(19), durationMinutes: 60 },
      { weekday: 4, startMinute: hour(20), durationMinutes: 60 },
      { weekday: 5, startMinute: hour(9), durationMinutes: 60 },
    ],
  },
  {
    key: "tutorSpeaking",
    headline: "Luyện Speaking Part 1, 2, 3 và Listening cho người mới bắt đầu",
    bio: "Mình từng ngại nói tiếng Anh nên hiểu rõ cảm giác của người mới. Buổi học gồm một phần hỏi đáp như phòng thi thật, sau đó mình nhận xét về độ trôi chảy, từ vựng và cách phát âm. Bạn sẽ có danh sách từ và cụm từ cần luyện thêm sau mỗi buổi.",
    specialties: ["SPEAKING", "LISTENING"],
    ieltsOverall: 7.5,
    teachingYears: 5,
    hourlyRateVnd: 280_000,
    availability: [
      { weekday: 1, startMinute: hour(18), durationMinutes: 60 },
      { weekday: 3, startMinute: hour(18), durationMinutes: 60 },
      { weekday: 3, startMinute: hour(19) + 30, durationMinutes: 60 },
      { weekday: 6, startMinute: hour(10), durationMinutes: 60 },
    ],
  },
  {
    key: "tutorAllround",
    headline: "Ôn tổng quát bốn kỹ năng, giá dễ chịu cho sinh viên",
    bio: "Mình mới dạy được 3 năm nên giá mềm hơn, và mình dành nhiều thời gian trả lời câu hỏi của bạn. Phù hợp nếu bạn đang ở mức band 5 đến 6 và cần một lộ trình ôn rõ ràng, chia nhỏ từng tuần. Mình hay dùng bài tập ngắn để bạn tự kiểm tra tiến bộ.",
    specialties: ["READING", "LISTENING", "WRITING"],
    ieltsOverall: 7,
    teachingYears: 3,
    hourlyRateVnd: 220_000,
    availability: [
      { weekday: 0, startMinute: hour(20), durationMinutes: 60 },
      { weekday: 2, startMinute: hour(20), durationMinutes: 60 },
      { weekday: 4, startMinute: hour(19), durationMinutes: 60 },
      { weekday: 6, startMinute: hour(15), durationMinutes: 60 },
    ],
  },
  {
    key: "applicant",
    headline: "Luyện nói tiếng Anh tự tin cho người đi làm",
    bio: "Mình có 2 năm hướng dẫn nhóm nhỏ luyện Speaking cho người đi làm bận rộn. Mình muốn tham gia IELTS Water để dạy kèm 1 kèm 1, tập trung vào Part 2 và Part 3 với cách triển khai ý rõ ràng và tự nhiên.",
    specialties: ["SPEAKING"],
    ieltsOverall: 7,
    teachingYears: 2,
    hourlyRateVnd: 250_000,
    availability: [],
  },
];

// ---- practice essays (Writing) ------------------------------------------------

export const ESSAY_TASK2_SLUG = "wrt-t2-advantage-disadvantage-language-apps";
export const ESSAY_TASK2 = `Nowadays, more and more people prefer to study foreign languages with mobile apps instead of attending classes with a teacher. In my opinion, the advantages of this trend clearly outweigh the disadvantages, although apps should not be the only tool for serious learners.

On the one hand, there are some drawbacks to learning with apps. First, an app cannot correct a learner's pronunciation or explain why a sentence sounds unnatural in a real conversation, so mistakes may stay for a long time. Second, studying alone requires strong self-discipline. Many people download an app with great enthusiasm but stop after a few weeks because nobody checks their progress. For example, several of my friends deleted their language app after one month because they felt bored.

On the other hand, I believe the benefits are more significant. The most obvious advantage is flexibility. A busy office worker can practise vocabulary for fifteen minutes on the bus, while a classroom lesson needs a fixed schedule and a long journey. Moreover, apps are much cheaper than traditional courses, and some of them are even free. This makes language learning available to people in remote areas who cannot afford a private teacher. In addition, features such as daily streaks and instant feedback keep learners motivated, and they can repeat an exercise as many times as they want without feeling embarrassed.

Furthermore, the disadvantages can be reduced easily. A learner who wants better speaking skills can combine the app with an online conversation lesson once a week, which still costs less than a full course.

In conclusion, although apps cannot fully replace a teacher, I am convinced that their low cost, convenience and motivating design make them a more positive development than a negative one.`;

export const ESSAY_TASK1_SLUG = "wrt-t1-pie-chart-smartphone-screen-time-by-activity";
export const ESSAY_TASK1 = `The pie chart illustrates how adults in one country divided their daily smartphone screen time between six types of app in 2023.

Overall, social media took the largest share of screen time, while other apps took the smallest. Communication and entertainment together accounted for most of the time that adults spent on their phones.

Social media was the most popular category, at 32 percent, which is nearly one third of the total. Messaging apps came second with 20 percent, so these two activities alone made up just over half of daily screen time. Video streaming was in third place at 18 percent, slightly lower than messaging.

The remaining three categories were considerably smaller. Gaming accounted for 12 percent, and web browsing for 10 percent. Other apps had the lowest proportion, at only 8 percent, which was four times smaller than the figure for social media. In summary, adults spent far more time on social and communication apps than on any other type of application.`;

// ---- saved vocabulary -----------------------------------------------------------

export type DemoWord = {
  term: string;
  meaningVi: string;
  context: string;
  skill: DemoSkill;
  lessonId: string;
  lessonTitle: string;
  status: "NEW" | "LEARNING" | "KNOWN";
  /** When the next review is due, in days from now; negative = already due. */
  dueInDays: number;
  reviewCount: number;
  correctCount: number;
  wrongCount: number;
  favorite?: boolean;
};

const URBAN_FARMING = { skill: "READING", lessonId: "urban-farming-demo", lessonTitle: "Urban Farming" } as const;
const URBAN_NOISE = { skill: "READING", lessonId: "urban-noise-demo", lessonTitle: "The Psychology of Urban Noise" } as const;
const EXPERTISE = { skill: "READING", lessonId: "expertise-practice-demo", lessonTitle: "Practice, Talent and the Making of an Expert" } as const;
const WRITING_APPS = { skill: "WRITING", lessonId: ESSAY_TASK2_SLUG, lessonTitle: "Learning languages with apps" } as const;
const CENTRE = { skill: "LISTENING", lessonId: "community-centre-enrolment", lessonTitle: "Community centre enrolment" } as const;

export const WORDS: DemoWord[] = [
  { term: "sustainable", meaningVi: "bền vững", context: "Vertical farms are often described as a sustainable way to feed growing cities.", ...URBAN_FARMING, status: "LEARNING", dueInDays: -2, reviewCount: 2, correctCount: 1, wrongCount: 1, favorite: true },
  { term: "nuisance", meaningVi: "sự phiền toái, điều gây khó chịu", context: "For decades, noise was treated as a nuisance rather than a health issue.", ...URBAN_NOISE, status: "NEW", dueInDays: -1, reviewCount: 0, correctCount: 0, wrongCount: 0 },
  { term: "mitigate", meaningVi: "làm giảm nhẹ, giảm thiểu", context: "Planting trees along busy roads can mitigate the effects of traffic noise.", ...URBAN_NOISE, status: "LEARNING", dueInDays: -1, reviewCount: 1, correctCount: 0, wrongCount: 1 },
  { term: "deliberate practice", meaningVi: "luyện tập có chủ đích", context: "Experts improve through deliberate practice, not simply through years of repetition.", ...EXPERTISE, status: "LEARNING", dueInDays: 0, reviewCount: 3, correctCount: 2, wrongCount: 1, favorite: true },
  { term: "outweigh", meaningVi: "có giá trị lớn hơn, vượt trội hơn", context: "I believe the benefits of language apps outweigh the drawbacks.", ...WRITING_APPS, status: "NEW", dueInDays: -3, reviewCount: 0, correctCount: 0, wrongCount: 0 },
  { term: "self-discipline", meaningVi: "tính tự kỷ luật", context: "Studying alone requires strong self-discipline.", ...WRITING_APPS, status: "LEARNING", dueInDays: 0, reviewCount: 2, correctCount: 2, wrongCount: 0 },
  { term: "enrolment", meaningVi: "sự đăng ký, ghi danh", context: "Enrolment for the evening classes closes on Friday.", ...CENTRE, status: "LEARNING", dueInDays: 1, reviewCount: 2, correctCount: 1, wrongCount: 1 },
  { term: "deposit", meaningVi: "tiền đặt cọc", context: "You need to pay a small deposit to keep your place on the course.", ...CENTRE, status: "NEW", dueInDays: 2, reviewCount: 0, correctCount: 0, wrongCount: 0 },
  { term: "peak hours", meaningVi: "giờ cao điểm", context: "The car park is usually full during peak hours.", ...CENTRE, status: "LEARNING", dueInDays: 3, reviewCount: 1, correctCount: 1, wrongCount: 0 },
  { term: "attribute to", meaningVi: "cho rằng là do, quy cho", context: "Researchers attribute the rise in stress levels to constant background noise.", ...URBAN_NOISE, status: "LEARNING", dueInDays: 4, reviewCount: 2, correctCount: 2, wrongCount: 0 },
  { term: "resilient", meaningVi: "kiên cường, có khả năng phục hồi", context: "Urban farms can make a city's food supply more resilient to shortages.", ...URBAN_FARMING, status: "KNOWN", dueInDays: 21, reviewCount: 5, correctCount: 5, wrongCount: 0 },
  { term: "in the long run", meaningVi: "về lâu dài", context: "Cheap apps may save money in the long run.", ...WRITING_APPS, status: "KNOWN", dueInDays: 30, reviewCount: 6, correctCount: 6, wrongCount: 0 },
  { term: "a wide range of", meaningVi: "nhiều loại, một loạt các", context: "The centre offers a wide range of courses for adults.", ...CENTRE, status: "KNOWN", dueInDays: 14, reviewCount: 4, correctCount: 4, wrongCount: 0 },
  { term: "crop yield", meaningVi: "năng suất cây trồng", context: "Controlled lighting can raise the crop yield per square metre.", ...URBAN_FARMING, status: "NEW", dueInDays: 5, reviewCount: 0, correctCount: 0, wrongCount: 0 },
];

// ---- community ---------------------------------------------------------------------

export type DemoComment = {
  by: DemoPerson["key"];
  body: string;
  /** Index in the same post's comments this one replies to. */
  replyTo?: number;
  /** Hours after the post. */
  afterHours: number;
  /** People who upvote this comment. */
  upvotedBy?: DemoPerson["key"][];
};

export type DemoPost = {
  by: DemoPerson["key"];
  type: "STATUS" | "BLOG" | "QUESTION" | "RESOURCE" | "EXPERIENCE";
  title?: string;
  body: string;
  tags: string[];
  daysAgo: number;
  upvotedBy: DemoPerson["key"][];
  downvotedBy?: DemoPerson["key"][];
  comments: DemoComment[];
};

export const POSTS: DemoPost[] = [
  {
    by: "learner",
    type: "QUESTION",
    title: "Làm sao để không mất điểm ở dạng True/False/Not Given?",
    body: "Mình đang ôn Reading để thi cuối năm. Dạng True/False/Not Given mình sai gần một nửa số câu, nhất là phân biệt False và Not Given. Mình thường chọn Not Given khi không thấy thông tin giống hệt trong bài. Mọi người có cách nào kiểm tra chắc chắn hơn không?",
    tags: ["reading", "ielts-tips", "questions-answers"],
    daysAgo: 6,
    upvotedBy: ["learner2", "tutorWriting", "tutorAllround", "tutorSpeaking"],
    comments: [
      { by: "tutorWriting", afterHours: 3, body: "Một mẹo đơn giản: tìm câu trong bài nói về đúng ý đó trước. Nếu có câu đó mà nội dung ngược lại thì là False, còn nếu bài hoàn toàn không nhắc đến ý đó thì mới là Not Given. Bạn đừng so sánh từng từ, hãy so sánh ý nghĩa.", upvotedBy: ["learner", "learner2", "tutorAllround"] },
      { by: "learner", afterHours: 5, replyTo: 0, body: "Cảm ơn cô, mình hiểu hơn rồi. Mình sẽ thử gạch chân câu liên quan trước khi chọn đáp án." },
      { by: "tutorAllround", afterHours: 9, body: "Bạn có thể ghi lại mỗi câu sai thuộc loại nào (nhầm False với Not Given hay ngược lại) trong một tuần. Sau đó sẽ thấy mình hay mắc lỗi nào nhất và sửa đúng chỗ." },
      { by: "learner2", afterHours: 20, body: "Mình cũng hay bị nhầm như bạn. Mình thấy làm lại bài đã sai và tự giải thích vì sao đáp án đúng giúp ích khá nhiều." },
    ],
  },
  {
    by: "learner2",
    type: "EXPERIENCE",
    title: "Mình tăng Listening từ 5.5 lên 6.5 sau 8 tuần như thế nào",
    body: "Chia sẻ lại cách mình luyện, hy vọng giúp được bạn nào đang kẹt ở Listening.\n\n- Mỗi ngày nghe 1 section, nghe xong mới xem đáp án.\n- Những câu sai mình nghe lại và chép đúng câu nói trong bài, không chỉ đọc transcript.\n- Mỗi tuần làm 1 bài full test để quen với việc tập trung 30 phút.\n\nĐiều giúp mình nhiều nhất là chép chính tả ngắn mỗi ngày, vì nó buộc mình nghe từng từ thay vì đoán.",
    tags: ["listening", "band-score-journey"],
    daysAgo: 4,
    upvotedBy: ["learner", "tutorSpeaking", "tutorAllround", "applicant"],
    comments: [
      { by: "learner", afterHours: 2, body: "Cảm ơn bạn đã chia sẻ! Phần chép chính tả mỗi ngày bạn dùng đoạn dài bao nhiêu giây?", upvotedBy: ["learner2"] },
      { by: "learner2", afterHours: 4, replyTo: 0, body: "Khoảng 20 đến 30 giây thôi, nghe lại nhiều lần đến khi chép đúng hết. Nhiều hơn thì dễ nản." },
      { by: "tutorSpeaking", afterHours: 12, body: "Cách này rất tốt. Mình bổ sung thêm: sau khi chép xong, bạn thử nhại lại theo giọng người nói, vừa giúp phát âm vừa nhớ cách các từ nối với nhau." },
    ],
  },
  {
    by: "tutorSpeaking",
    type: "RESOURCE",
    title: "Cách nói đủ 2 phút ở Speaking Part 2",
    body: "Nhiều bạn dừng sau 1 phút vì hết ý. Mình hay hướng dẫn học viên chia bài nói thành bốn phần nhỏ:\n\n1. Giới thiệu ngắn: đó là ai, cái gì, ở đâu.\n2. Mô tả chi tiết: nhìn thấy gì, nghe thấy gì, cảm thấy gì.\n3. Một kỷ niệm hoặc một ví dụ cụ thể.\n4. Vì sao điều đó quan trọng với bạn.\n\nCue card luôn có 3 đến 4 gợi ý, bạn không cần đi theo đúng thứ tự, miễn là nói trôi chảy và có ví dụ.",
    tags: ["speaking", "ielts-tips"],
    daysAgo: 3,
    upvotedBy: ["learner", "learner2", "tutorWriting", "applicant"],
    comments: [
      { by: "learner", afterHours: 6, body: "Bốn bước này dễ nhớ quá. Hôm nay mình sẽ thử với đề “A café you enjoy visiting”.", upvotedBy: ["tutorSpeaking"] },
      { by: "applicant", afterHours: 10, body: "Mình cũng thường dạy học viên phần kỷ niệm cụ thể, vì nó giúp bài nói tự nhiên hơn nhiều." },
    ],
  },
  {
    by: "tutorWriting",
    type: "BLOG",
    title: "3 lỗi thường gặp ở Writing Task 2 mà mình hay thấy",
    body: "Sau nhiều năm chấm bài, đây là ba lỗi mình gặp nhiều nhất:\n\n1. Không trả lời đúng câu hỏi của đề. Ví dụ đề hỏi “advantages outweigh disadvantages” nhưng bài chỉ liệt kê hai bên mà không đưa ra kết luận.\n2. Mỗi đoạn có quá nhiều ý nhưng không giải thích. Một ý, một lời giải thích, một ví dụ là đủ cho một đoạn thân bài.\n3. Dùng từ nối máy móc ở mọi câu. “Moreover”, “Furthermore” lặp lại liên tục khiến bài đọc khó chịu.\n\nCách sửa thì đơn giản: đọc kỹ đề, lập dàn ý 3 phút trước khi viết, và để lại 3 phút cuối để đọc soát.",
    tags: ["writing", "grammar", "ielts-tips"],
    daysAgo: 2,
    upvotedBy: ["learner", "learner2", "tutorAllround", "tutorSpeaking", "applicant"],
    comments: [
      { by: "learner2", afterHours: 4, body: "Lỗi số 1 đúng là mình hay mắc. Mình sẽ gạch chân động từ chỉ yêu cầu trong đề trước khi viết.", upvotedBy: ["tutorWriting"] },
      { by: "tutorAllround", afterHours: 8, body: "Mình đồng ý, lập dàn ý 3 phút thực sự tiết kiệm thời gian về sau." },
    ],
  },
  {
    by: "learner",
    type: "STATUS",
    body: "Tuần này mình hoàn thành 3 bài Reading, 2 bài Listening và 1 bài Writing. Chuỗi ngày học liên tục đang là 11 ngày. Mục tiêu tuần sau là viết thêm một bài Task 1 và xin nhận xét từ một cô giáo.",
    tags: ["study-journal"],
    daysAgo: 1,
    upvotedBy: ["learner2", "tutorAllround", "tutorWriting"],
    comments: [
      { by: "learner2", afterHours: 3, body: "Cố lên bạn! Mình cũng đang giữ chuỗi ngày học, cùng nhau cố gắng nhé." },
    ],
  },
  {
    by: "learner2",
    type: "QUESTION",
    title: "Nên ôn từ vựng theo chủ đề hay theo bài đọc?",
    body: "Mình đang lưu từ vựng từ các bài Reading, nhưng thấy từ theo chủ đề (môi trường, giáo dục, công nghệ) có vẻ dễ dùng cho Writing hơn. Mọi người đang ôn theo cách nào và thấy cách nào nhớ lâu hơn?",
    tags: ["vocabulary", "questions-answers"],
    daysAgo: 0,
    upvotedBy: ["learner", "tutorAllround"],
    comments: [
      { by: "tutorAllround", afterHours: 1, body: "Mình khuyên dùng cả hai: lưu từ trong ngữ cảnh bài đọc để hiểu cách dùng, sau đó nhóm lại theo chủ đề mỗi cuối tuần để viết câu của riêng bạn." },
      { by: "learner", afterHours: 1.5, body: "Mình lưu từ ngay trong bài đọc rồi ôn bằng thẻ nhớ mỗi ngày vài phút. Mình thấy nhớ lâu hơn khi từ đi kèm một câu ví dụ." },
    ],
  },
];

// ---- reviews of finished lessons ------------------------------------------------------

export const REVIEW_COMMENTS = {
  tutorWritingByLearner: "Cô chỉ ra đúng những lỗi lặp lại trong bài viết của em và hướng dẫn viết lại từng đoạn. Sau buổi học em thấy cách triển khai ý rõ ràng hơn nhiều.",
  tutorSpeakingByLearner2: "Buổi học như một phiên Speaking thật, thầy nhận xét cụ thể về độ trôi chảy và gợi ý cụm từ để dùng lại. Em thấy tự tin hơn khi nói.",
  tutorAllroundByLearner2: "Cô giải thích kỹ và kiên nhẫn, bài tập cô giao vừa sức. Em muốn học thêm vài buổi nữa.",
  tutorAllroundByLearner: "Buổi học rõ ràng, có lộ trình cho tuần tới. Cô trả lời hết các câu hỏi của em về Reading.",
} as const;
