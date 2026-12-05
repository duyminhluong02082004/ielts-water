import { PEOPLE, POSTS, TUTORS, type DemoPerson, type DemoPost, type DemoTutor } from "./demo-content";

/**
 * SEED-01 — the written content of the showcase seed: ten demo learners, the three tutors, and community posts.
 * Data only; showcase-seed.ts decides how it reaches the database. Everything is plainly sample material:
 * every display name ends in "(demo)" and every email is @example.test. The seed only ever adds rows.
 */

export type Rgb = [number, number, number];

// Every learner joined more than 22 days ago: before the oldest post (21 days + a few hours) and the first Arena match.
export type ShowcaseLearner = {
  key: string;
  displayName: string;
  /** A-Z only (the avatar font has no diacritics). */
  initials: string;
  joinedDaysAgo: number;
  avatar: { top: Rgb; bottom: Rgb };
  /** Arena: chance of answering a question right, 0-1. Spreads the leaderboard. */
  skill: number;
  /** Arena: how often this person plays relative to the others. */
  activity: number;
};

export const SHOWCASE_LEARNERS: ShowcaseLearner[] = [
  { key: "hoangnam", displayName: "Hoàng Nam (demo)", initials: "HN", joinedDaysAgo: 36, avatar: { top: [56, 189, 248], bottom: [3, 105, 161] }, skill: 0.78, activity: 1.3 },
  { key: "thutrang", displayName: "Thu Trang (demo)", initials: "TT", joinedDaysAgo: 34, avatar: { top: [251, 146, 60], bottom: [194, 65, 12] }, skill: 0.86, activity: 1.2 },
  { key: "giahuy", displayName: "Gia Huy (demo)", initials: "GH", joinedDaysAgo: 33, avatar: { top: [52, 211, 153], bottom: [4, 120, 87] }, skill: 0.92, activity: 1.5 },
  { key: "khanhlinh", displayName: "Khánh Linh (demo)", initials: "KL", joinedDaysAgo: 31, avatar: { top: [244, 114, 182], bottom: [157, 23, 77] }, skill: 0.7, activity: 1.0 },
  { key: "tuankiet", displayName: "Tuấn Kiệt (demo)", initials: "TK", joinedDaysAgo: 30, avatar: { top: [167, 139, 250], bottom: [91, 33, 182] }, skill: 0.63, activity: 0.9 },
  { key: "baongoc", displayName: "Bảo Ngọc (demo)", initials: "BN", joinedDaysAgo: 28, avatar: { top: [250, 204, 21], bottom: [161, 98, 7] }, skill: 0.83, activity: 1.0 },
  { key: "dangkhoa", displayName: "Đăng Khoa (demo)", initials: "DK", joinedDaysAgo: 27, avatar: { top: [96, 165, 250], bottom: [29, 78, 216] }, skill: 0.64, activity: 0.8 },
  { key: "phuongthao", displayName: "Phương Thảo (demo)", initials: "PT", joinedDaysAgo: 25, avatar: { top: [248, 113, 113], bottom: [185, 28, 28] }, skill: 0.74, activity: 0.9 },
  { key: "vietanh", displayName: "Việt Anh (demo)", initials: "VA", joinedDaysAgo: 24, avatar: { top: [45, 212, 191], bottom: [15, 118, 110] }, skill: 0.57, activity: 0.7 },
  { key: "maichi", displayName: "Mai Chi (demo)", initials: "MC", joinedDaysAgo: 23, avatar: { top: [192, 132, 252], bottom: [126, 34, 206] }, skill: 0.67, activity: 0.8 },
];

/** The three approved tutors of demo-content.ts (the fourth, the applicant, is not seeded: nothing waits in a review queue). */
export const SHOWCASE_TUTOR_KEYS = ["tutorWriting", "tutorSpeaking", "tutorAllround"] as const satisfies readonly DemoPerson["key"][];
export type ShowcaseTutorKey = (typeof SHOWCASE_TUTOR_KEYS)[number];

const TUTOR_EMAIL_PART: Record<ShowcaseTutorKey, string> = {
  tutorWriting: "tutor.thuha",
  tutorSpeaking: "tutor.ducminh",
  tutorAllround: "tutor.hailinh",
};

export type ShowcaseTutor = { key: ShowcaseTutorKey; emailPart: string; person: DemoPerson; profile: DemoTutor };

export const SHOWCASE_TUTORS: ShowcaseTutor[] = SHOWCASE_TUTOR_KEYS.map((key) => {
  const person = PEOPLE.find((candidate) => candidate.key === key);
  const profile = TUTORS.find((candidate) => candidate.key === key);
  if (!person || !profile) throw new Error(`demo-content.ts has no tutor "${key}".`);
  return { key, emailPart: TUTOR_EMAIL_PART[key], person, profile };
});

export const showcaseEmail = (namespace: string, part: string) => `${namespace}.${part}@example.test`;

// ---- community ------------------------------------------------------------------------

export type ShowcaseComment = {
  by: string;
  body: string;
  /** Index in the same post's comments this one replies to. */
  replyTo?: number;
  /** Hours after the post. */
  afterHours: number;
  /** How many other people upvote it. */
  up?: number;
};

export type ShowcasePost = {
  /** Stable key: with the namespace it fixes the post's id, so a second run finds the post again. */
  key: string;
  by: string;
  type: "STATUS" | "BLOG" | "QUESTION" | "RESOURCE" | "EXPERIENCE";
  title?: string;
  body: string;
  tags: string[];
  /** How long ago it was posted, at most about three weeks. */
  daysAgo: number;
  up: number;
  down?: number;
  comments: ShowcaseComment[];
};

// The two learners and the applicant of demo-content.ts become three showcase learners; the tutors stay tutors.
const ACTOR: Record<DemoPerson["key"], string> = {
  learner: "hoangnam",
  learner2: "thutrang",
  applicant: "giahuy",
  admin: "hoangnam",
  tutorWriting: "tutorWriting",
  tutorSpeaking: "tutorSpeaking",
  tutorAllround: "tutorAllround",
};

/** The posts of demo-content.ts, stretched from one week to about three, with people mapped to showcase accounts. */
function reusedPosts(): ShowcasePost[] {
  return POSTS.map((post: DemoPost, index) => ({
    key: `base-${index}`,
    by: ACTOR[post.by],
    type: post.type,
    ...(post.title ? { title: post.title } : {}),
    body: post.body,
    tags: post.tags,
    daysAgo: post.daysAgo * 3,
    up: post.upvotedBy.length,
    ...(post.downvotedBy?.length ? { down: post.downvotedBy.length } : {}),
    comments: post.comments.map((comment) => ({
      by: ACTOR[comment.by],
      body: comment.body,
      ...(comment.replyTo !== undefined ? { replyTo: comment.replyTo } : {}),
      afterHours: comment.afterHours,
      ...(comment.upvotedBy?.length ? { up: comment.upvotedBy.length } : {}),
    })),
  }));
}

const EXTRA_POSTS: ShowcasePost[] = [
  {
    key: "extra-0",
    by: "khanhlinh",
    type: "QUESTION",
    title: "Nghe chép chính tả hay làm đề luôn thì tốt hơn?",
    body: "Mình đang kẹt ở Listening Part 3 và Part 4, hay bỏ sót các từ ngắn như \"a\", \"the\" hay đuôi \"-s\". Có bạn nào dùng cách nghe chép chính tả trước rồi mới làm đề không? Mình không biết dành bao nhiêu thời gian cho mỗi cách thì hợp lý.",
    tags: ["listening", "questions-answers"],
    daysAgo: 19,
    up: 4,
    comments: [
      { by: "tutorSpeaking", afterHours: 5, body: "Mình khuyên 15 phút chép chính tả mỗi ngày, chỉ một đoạn ngắn nghe đi nghe lại, rồi cuối tuần mới làm một đề hoàn chỉnh. Chép chính tả giúp tai quen với đuôi từ và từ nối.", up: 3 },
      { by: "hoangnam", afterHours: 9, replyTo: 0, body: "Mình làm đúng như vậy và thấy lỗi bỏ sót đuôi -s giảm hẳn sau ba tuần." },
      { by: "khanhlinh", afterHours: 12, replyTo: 1, body: "Cảm ơn mọi người, mình sẽ thử 15 phút mỗi tối." },
    ],
  },
  {
    key: "extra-1",
    by: "tuankiet",
    type: "EXPERIENCE",
    title: "Lần đầu thi thử Writing: mình mất điểm ở đâu",
    body: "Hôm qua mình làm bài Writing Task 2 đầu tiên trong đúng 40 phút. Kết quả là mình viết quá dài ở phần mở bài, thân bài thứ hai thiếu ví dụ và không còn thời gian đọc lại.\n\nLần sau mình sẽ chia thời gian như sau: 5 phút lập dàn ý, 30 phút viết, 5 phút đọc soát. Mở bài chỉ hai câu.",
    tags: ["writing", "band-score-journey"],
    daysAgo: 17,
    up: 5,
    comments: [
      { by: "tutorWriting", afterHours: 4, body: "Chia thời gian như bạn dự định là hợp lý. Mở bài hai câu là đủ: một câu diễn đạt lại đề, một câu nêu quan điểm của bạn.", up: 2 },
      { by: "baongoc", afterHours: 8, body: "Mình cũng từng quên đọc soát. Có một bước hay là kiểm tra đúng ba thứ: số ít số nhiều, thì của động từ và mạo từ." },
    ],
  },
  {
    key: "extra-2",
    by: "baongoc",
    type: "RESOURCE",
    title: "Cách ghi chú nhanh cho dạng Matching Headings",
    body: "Mình chia sẻ cách làm giúp mình tiết kiệm khá nhiều thời gian:\n\n1. Đọc các heading trước và gạch chân từ khoá của từng heading.\n2. Với mỗi đoạn, chỉ đọc câu đầu và câu cuối, ghi ý chính bằng 3 đến 4 từ bên lề.\n3. Ghép những đoạn dễ trước, các heading còn lại tự thu hẹp.\n4. Cẩn thận với heading có từ giống trong bài nhưng ý khác: đó thường là bẫy.\n\nMỗi đoạn mình chỉ dành khoảng một phút.",
    tags: ["reading", "resources", "ielts-tips"],
    daysAgo: 15,
    up: 6,
    comments: [
      { by: "thutrang", afterHours: 3, body: "Cách này đúng với kinh nghiệm của mình. Mình bổ sung thêm là đừng quay lại sửa quá nhiều lần, thường lựa chọn đầu tiên đúng hơn.", up: 2 },
      { by: "dangkhoa", afterHours: 7, body: "Mình hay mắc bẫy ở bước 4. Cảm ơn bạn đã nhắc." },
    ],
  },
  {
    key: "extra-3",
    by: "dangkhoa",
    type: "BLOG",
    title: "Mình học collocation như thế nào để viết tự nhiên hơn",
    body: "Trước đây mình học từ đơn lẻ và viết những câu rất gượng, ví dụ \"do a decision\". Từ khi chuyển sang học theo cụm, bài viết của mình đỡ lỗi hơn nhiều.\n\nCách làm của mình:\n- Mỗi bài đọc chọn 5 cụm đi cùng nhau, ví dụ \"make a decision\", \"raise awareness\", \"play a role\".\n- Viết một câu của riêng mình với mỗi cụm, không chép lại câu trong bài.\n- Cuối tuần ôn lại bằng thẻ nhớ, che động từ và tự điền.\n\nSau một tháng, mình thấy mình dùng động từ chính xác hơn rõ rệt.",
    tags: ["vocabulary", "writing", "grammar"],
    daysAgo: 13,
    up: 5,
    comments: [
      { by: "tutorAllround", afterHours: 6, body: "Viết câu của riêng mình là bước quan trọng nhất. Chỉ đọc lại thì rất dễ quên.", up: 3 },
      { by: "phuongthao", afterHours: 10, body: "Mình cũng đang lưu từ ngay trong bài đọc, nhưng chưa nhóm theo cụm. Mình sẽ thử cách của bạn." },
    ],
  },
  {
    key: "extra-4",
    by: "phuongthao",
    type: "STATUS",
    body: "Hôm nay là ngày thứ 9 liên tiếp mình giữ chuỗi ngày học. Mỗi ngày chỉ cần 20 phút nhưng đều đặn, mình thấy tốc độ đọc đã nhanh hơn so với tuần đầu.",
    tags: ["study-journal"],
    daysAgo: 12,
    up: 4,
    comments: [
      { by: "maichi", afterHours: 2, body: "Giỏi quá! Mình mới được 4 ngày, cố gắng theo bạn." },
    ],
  },
  {
    key: "extra-5",
    by: "vietanh",
    type: "QUESTION",
    title: "Speaking Part 3 hay bí ý, mọi người xử lý thế nào?",
    body: "Ở Part 1 và Part 2 mình nói ổn, nhưng sang Part 3 giám khảo hỏi những câu về xã hội như \"Why do some people prefer to live in big cities?\" thì mình chỉ nói được một hai câu rồi dừng. Mọi người có khung trả lời nào dễ nhớ không?",
    tags: ["speaking", "questions-answers"],
    daysAgo: 10,
    up: 3,
    comments: [
      { by: "tutorSpeaking", afterHours: 4, body: "Thử khung bốn bước: trả lời thẳng, đưa một lý do, một ví dụ ngắn, rồi nói thêm quan điểm ngược lại (\"on the other hand\"). Chỉ cần luyện khung này vài ngày là bạn thấy ý ra dễ hơn nhiều.", up: 4 },
      { by: "giahuy", afterHours: 7, body: "Mình dùng đúng khung này và Part 3 là phần mình thấy tự tin nhất bây giờ." },
      { by: "vietanh", afterHours: 9, replyTo: 0, body: "Cảm ơn thầy, em sẽ luyện theo khung này mỗi ngày." },
    ],
  },
  {
    key: "extra-6",
    by: "maichi",
    type: "EXPERIENCE",
    title: "Reading từ band 5.0 lên 6.0 trong 6 tuần",
    body: "Điểm Reading của mình từng chỉ khoảng 5.0 vì hết giờ trước khi làm xong Passage 3. Những gì giúp mình:\n\n- Làm Passage 1 trong 15 phút, Passage 2 trong 20 phút, để dành 25 phút cho Passage 3.\n- Không đọc kỹ từng câu: đọc lướt để nắm ý đoạn, rồi tìm chi tiết theo từ khoá trong câu hỏi.\n- Sau mỗi bài, ghi lại 5 từ mới và nguyên nhân từng câu sai.\n\nBây giờ mình hoàn thành đủ ba bài và điểm khoảng 6.0 đến 6.5.",
    tags: ["reading", "band-score-journey"],
    daysAgo: 8,
    up: 7,
    comments: [
      { by: "hoangnam", afterHours: 3, body: "Chia thời gian cho ba passage là điều mình cũng đang tập. Cảm ơn bạn đã chia sẻ cụ thể.", up: 2 },
      { by: "tutorAllround", afterHours: 6, body: "Việc ghi lại nguyên nhân từng câu sai là thói quen rất tốt. Sau vài tuần bạn sẽ thấy rõ mình hay sai ở dạng nào.", up: 3 },
    ],
  },
  {
    key: "extra-7",
    by: "tutorAllround",
    type: "RESOURCE",
    title: "Kế hoạch ôn 4 tuần cho người đang ở band 5.5",
    body: "Đây là khung mình hay đưa cho học viên mới, bạn chỉnh theo thời gian của mình:\n\nTuần 1: làm quen đề, mỗi ngày một section Listening và một passage Reading, chỉ ghi lại lỗi sai.\nTuần 2: sửa dạng câu hay sai nhất, thêm hai bài Writing Task 1.\nTuần 3: thi thử cả Reading và Listening, thêm hai bài Task 2.\nTuần 4: ôn từ vựng đã lưu, luyện Speaking Part 2 mỗi ngày.\n\nQuan trọng nhất là đều đặn mỗi ngày, ít nhưng chắc.",
    tags: ["ielts-tips", "resources"],
    daysAgo: 7,
    up: 8,
    comments: [
      { by: "tuankiet", afterHours: 5, body: "Mình sẽ bắt đầu tuần 1 từ tối nay. Cảm ơn cô!", up: 1 },
      { by: "vietanh", afterHours: 8, body: "Khung này rõ ràng quá, mình lưu lại để làm theo." },
    ],
  },
  {
    key: "extra-8",
    by: "thutrang",
    type: "QUESTION",
    title: "Overview của Writing Task 1 nên viết dài bao nhiêu?",
    body: "Mình thấy nhiều bài mẫu có phần overview chỉ một câu, nhưng cũng có bài viết hai hoặc ba câu. Overview ngắn có bị trừ điểm không? Và có nên đưa số liệu vào overview không?",
    tags: ["writing", "questions-answers"],
    daysAgo: 6,
    up: 3,
    comments: [
      { by: "tutorWriting", afterHours: 3, body: "Hai câu là đẹp: nêu xu hướng chung hoặc điểm nổi bật nhất. Overview không cần số liệu cụ thể, số liệu để dành cho các đoạn chi tiết.", up: 5 },
      { by: "thutrang", afterHours: 6, replyTo: 0, body: "Mình hiểu rồi, cảm ơn cô nhiều!" },
    ],
  },
  {
    key: "extra-9",
    by: "tutorSpeaking",
    type: "BLOG",
    title: "Phát âm đuôi -s và -ed: lỗi nhỏ nhưng mất điểm",
    body: "Nhiều học viên của mình nói rất trôi chảy nhưng bỏ sót âm cuối, và giám khảo nghe thấy ngay. Hai lỗi hay gặp nhất:\n\n1. Đuôi -s/-es: có ba cách đọc là /s/, /z/ và /ɪz/. Bạn không cần thuộc quy tắc, chỉ cần nhớ đừng bỏ âm cuối.\n2. Đuôi -ed: có ba cách đọc là /t/, /d/ và /ɪd/. Ví dụ \"worked\" đọc là /wɜːkt/, không đọc \"work-ed\".\n\nCách luyện đơn giản: ghi âm 1 phút bạn nói, nghe lại và đếm số âm cuối bạn bỏ sót.",
    tags: ["pronunciation", "speaking"],
    daysAgo: 4,
    up: 6,
    comments: [
      { by: "khanhlinh", afterHours: 4, body: "Mình vừa ghi âm thử và phát hiện mình bỏ gần hết đuôi -ed. Cảm ơn thầy đã nhắc.", up: 2 },
      { by: "giahuy", afterHours: 9, body: "Mẹo ghi âm rồi đếm lỗi rất hiệu quả, mình cũng làm mỗi tuần một lần." },
    ],
  },
  {
    key: "extra-10",
    by: "giahuy",
    type: "STATUS",
    body: "Tuần này mình chơi Arena khá nhiều và nhận ra đây là cách ôn từ vựng rất vui: mỗi trận 10 câu, sai câu nào là nhớ luôn từ đó. Ai muốn thử đấu thì cứ vào hàng chờ nhé.",
    tags: ["vocabulary", "study-journal"],
    daysAgo: 2,
    up: 5,
    comments: [
      { by: "thutrang", afterHours: 2, body: "Mình đang đuổi theo thứ hạng của bạn đây, đợi mình nhé!" },
      { by: "vietanh", afterHours: 5, body: "Mình mới chơi vài trận nhưng đúng là nhớ từ lâu hơn khi ôn bằng cách này." },
    ],
  },
  {
    key: "extra-11",
    by: "hoangnam",
    type: "STATUS",
    body: "Hôm nay mình làm xong một bài Reading đầy đủ ba passage trong 58 phút, đúng 31 câu. Mục tiêu tuần sau là làm Passage 3 nhanh hơn.",
    tags: ["reading", "study-journal"],
    daysAgo: 1,
    up: 3,
    comments: [
      { by: "baongoc", afterHours: 1.5, body: "Tốt lắm! Passage 3 của mình cũng hay chậm, bạn có mẹo gì chia sẻ không?" },
    ],
  },
];

export const SHOWCASE_POSTS: ShowcasePost[] = [...reusedPosts(), ...EXTRA_POSTS];
