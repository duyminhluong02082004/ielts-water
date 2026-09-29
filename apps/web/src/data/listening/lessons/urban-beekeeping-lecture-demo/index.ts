import type { ListeningLesson } from "../../../../types/listening.types";

// Listening demo #4 — Section 4-style: a single-speaker academic lecture,
// the hardest of the four demo lessons (denser vocabulary, no repeated
// signposting, longer stretches between answerable facts). Original
// writing, not a real IELTS test or lecture. No `speaker`, same as the
// Section 2 demo — one voice throughout.

const script = [
  {
    text: "Today I want to look at a relatively recent trend in environmental policy: the rise of urban beekeeping.",
  },
  {
    text: "Although honeybees have been kept by humans for thousands of years, keeping hives within city limits only became widespread from around the early two-thousands onward.",
  },
  {
    text: "One of the earliest and most influential urban beekeeping programmes was launched in London in two thousand and eight, partly in response to growing concern about declining bee populations.",
  },
  {
    text: "Supporters argue that cities can actually provide excellent conditions for bees, since parks, gardens and even balconies often contain a wider variety of flowering plants than large-scale farmland.",
  },
  {
    text: "A typical urban hive can produce around twenty kilograms of honey per year, although this figure varies considerably depending on the local climate and the density of flowering plants nearby.",
  },
  { text: "However, the rapid growth in the number of hives has also created some unexpected problems." },
  {
    text: "In several major cities, researchers have found that an oversupply of honeybees can actually compete with wild pollinator species, such as solitary bees, for limited food sources.",
  },
  {
    text: "As a result, some city councils have introduced licensing systems, requiring residents to register any hive before installing it on a rooftop or in a garden.",
  },
  {
    text: "Looking ahead, most researchers agree that the priority should shift from simply increasing the number of hives to improving the overall availability of flowering plants across the city.",
  },
];

const questions: ListeningLesson["questions"] = [
  {
    id: 1,
    questionNumber: 1,
    questionType: "MULTIPLE_CHOICE",
    rendererType: "SELECT",
    questionText: "When did urban beekeeping become widespread?",
    options: ["The 1990s", "The early 2000s", "The 1980s"],
    correctAnswer: "The early 2000s",
    explanationVi:
      "Diễn giả nói: \"became widespread from around the early two-thousands onward\" — đầu những năm 2000.",
  },
  {
    id: 2,
    questionNumber: 2,
    questionType: "MULTIPLE_CHOICE",
    rendererType: "SELECT",
    questionText: "Why did London launch its programme in 2008?",
    options: ["To increase honey exports", "Concern about declining bee populations", "A new government tax"],
    correctAnswer: "Concern about declining bee populations",
    explanationVi:
      "Diễn giả nói: \"in response to growing concern about declining bee populations\" — do lo ngại số lượng ong suy giảm.",
  },
  {
    id: 3,
    questionNumber: 3,
    questionType: "MULTIPLE_CHOICE",
    rendererType: "SELECT",
    questionText: "What problem can too many urban hives cause?",
    options: ["They produce too much honey", "They compete with wild pollinators", "They damage building rooftops"],
    correctAnswer: "They compete with wild pollinators",
    explanationVi:
      "Diễn giả nói: \"can actually compete with wild pollinator species\" — cạnh tranh với loài thụ phấn hoang dã.",
  },
  {
    id: 4,
    questionNumber: 4,
    questionType: "SHORT_ANSWER",
    rendererType: "TEXT_INPUT",
    questionText: "Average honey produced per hive per year: ___ kilograms",
    correctAnswer: "20",
    explanationVi: "Diễn giả nói: \"around twenty kilograms of honey per year\" — khoảng 20kg mỗi năm.",
  },
  {
    id: 5,
    questionNumber: 5,
    questionType: "SHORT_ANSWER",
    rendererType: "TEXT_INPUT",
    questionText: "Example of a wild pollinator species mentioned: ___ bees",
    correctAnswer: "solitary",
    explanationVi: "Diễn giả nói: \"such as solitary bees\" — ong sống đơn độc (solitary bees).",
  },
  {
    id: 6,
    questionNumber: 6,
    questionType: "SHORT_ANSWER",
    rendererType: "TEXT_INPUT",
    questionText: "Some city councils now require residents to ___ any hive before installing it.",
    correctAnswer: "register",
    explanationVi:
      "Diễn giả nói: \"requiring residents to register any hive\" — phải đăng ký tổ ong trước khi lắp đặt.",
  },
  {
    id: 7,
    questionNumber: 7,
    questionType: "SHORT_ANSWER",
    rendererType: "TEXT_INPUT",
    questionText: "Future priority should shift toward improving the availability of ___ plants.",
    correctAnswer: "flowering",
    explanationVi:
      "Diễn giả nói: \"improving the overall availability of flowering plants\" — tăng lượng cây có hoa trong thành phố.",
  },
];

export const urbanBeekeepingLectureListeningDemo: ListeningLesson = {
  testId: "urban-beekeeping-lecture-demo",
  title: "The Rise of Urban Beekeeping",
  subtitle: "IELTS Listening · Section 4-style · Demo Lesson",
  examType: "IELTS",
  skill: "LISTENING",
  status: "PUBLISHED",
  estimatedTimeMinutes: 6,
  timeLimitMinutes: 6,
  topic: "Environment & Science",
  difficulty: "Band 6.5-8.0",
  source: "Teacher-created Demo",
  script,
  questions,
};
