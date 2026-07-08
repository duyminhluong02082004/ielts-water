import type {
  QuestionNavigatorItem,
  ReadingLesson,
} from "../../types/reading.types";

export const kakapoReadingDemo = {
  testId: "kakapo-test-1",
  title: "The Kākāpō",
  subtitle: "IELTS Reading · Passage 1 · Demo Lesson",
  examType: "IELTS",
  skill: "READING",
  status: "PUBLISHED",
  passageNumber: 1,
  estimatedTimeMinutes: 20,
  difficulty: "Band 5.5-7.0",
  topic: "Animals & Conservation",
  source: "Demo lesson for IELTS Water",
  mediaLinks: {
    introVideoUrl: "",
    explanationVideoUrl: "",
    sourcePdfUrl: "",
    diagramImageUrl: "",
  },

  paragraphs: [
    {
      id: "p1",
      titleEn: "Species profile",
      titleVi: "Giới thiệu loài",
      text: "The kākāpō is a nocturnal, flightless parrot that is critically endangered and one of New Zealand's unique treasures. The kākāpō, also known as the owl parrot, is a large, forest-dwelling bird, with a pale owl-like face. Up to 64 cm in length, it has predominantly yellow-green feathers, forward-facing eyes, a large grey beak, large blue feet, and relatively short wings and tail. It is the world's only flightless parrot, and is also possibly one of the world's longest-living birds, with a reported lifespan of up to 100 years.",
    },
    {
      id: "p2",
      titleEn: "Lifestyle and diet",
      titleVi: "Lối sống và chế độ ăn",
      text: "Kākāpō are solitary birds and tend to occupy the same home range for many years. They forage on the ground and climb high into trees. They often leap from trees and flap their wings, but at best manage a controlled descent to the ground. They are entirely vegetarian, with their diet including the leaves, roots and bark of trees as well as bulbs, and fern fronds.",
    },
    {
      id: "p3",
      titleEn: "Breeding and vulnerability",
      titleVi: "Sinh sản và điểm yếu",
      text: "Kākāpō breed in summer and autumn, but only in years when food is plentiful. Males play no part in incubation or chick-rearing - females alone incubate eggs and feed the chicks. The 1-4 eggs are laid in soil, which is repeatedly turned over before and during incubation. The female kākāpō has to spend long periods away from the nest searching for food, which leaves the unattended eggs and chicks particularly vulnerable to predators.",
    },
  ],

  questions: [
    {
      id: 1,
      questionNumber: 1,
      questionType: "TRUE_FALSE_NOT_GIVEN",
      rendererType: "SELECT",
      questionText:
        "There are other parrots that share the kākāpō's inability to fly.",
      options: ["TRUE", "FALSE", "NOT GIVEN"],
      correctAnswer: "FALSE",
      evidence: "It is the world's only flightless parrot.",
evidenceText: "It is the world's only flightless parrot",
displayEvidence: "It is the world's only flightless parrot.",
      explanationVi:
        "Câu hỏi nói có những loài vẹt khác cũng không bay được. Nhưng bài nói kākāpō là loài vẹt không bay duy nhất trên thế giới, nên đáp án là FALSE.",
      topic: "Animals & Conservation",
      subSkill: "Identifying factual contradiction",
      difficulty: "Band 5.5-6.5",
            learningReview: {
        questionFocus: {
          en: "Is the kākāpō the only flightless parrot, or are there other parrots with the same feature?",
          vi: "Kākāpō là loài vẹt không bay duy nhất, hay còn loài vẹt khác cũng có đặc điểm này?",
        },

        reason: {
          en: "The passage says the kākāpō is the world's only flightless parrot. Therefore, the statement about other parrots sharing this inability directly contradicts the passage.",
          vi: "Bài đọc nói kākāpō là loài vẹt không bay duy nhất trên thế giới. Vì vậy, câu hỏi nói có loài vẹt khác cũng không bay là mâu thuẫn trực tiếp với bài đọc.",
        },

        answerLogic: {
          en: "FALSE because the passage directly contradicts the statement.",
          vi: "Đáp án là FALSE vì bài đọc phủ định trực tiếp nội dung của câu hỏi.",
        },

        readingTakeaway: {
          en: "When the passage uses an absolute word like “only”, check carefully whether the question adds another group or possibility.",
          vi: "Khi bài đọc dùng từ tuyệt đối như “only”, hãy kiểm tra thật kỹ xem câu hỏi có thêm một nhóm hay khả năng khác không.",
        },

        keywordBridge: [
          {
            questionSide: "other parrots",
            passageSide: "world's only",
          },
          {
            questionSide: "inability to fly",
            passageSide: "flightless",
          },
        ],

        trapInsight: {
          name: "Absolute-word trap",
          explanationEn: "The word “only” excludes the possibility that other parrots share the same feature.",
          explanationVi: "Từ “only” loại trừ khả năng có loài vẹt khác cùng có đặc điểm này.",
          tipEn: "Be careful with absolute words such as only, all, never and always.",
          tipVi: "Cẩn thận với các từ tuyệt đối như only, all, never và always.",
        },

        whatFooledYou: {
          en: "You may have focused on the shared idea of being flightless and missed the word “only”.",
          vi: "Bạn có thể đã chú ý vào ý “không bay được” nhưng bỏ sót từ “only”.",
        },

        optionCheck: [
          {
            option: "TRUE",
            whyTempting: "The question and the passage both mention the idea of being unable to fly.",
            whyNotBest: "TRUE is not correct because the question adds “other parrots”, while the passage says the kākāpō is the world's only flightless parrot.",
          },
          {
            option: "NOT GIVEN",
            whyTempting: "Learners may think the passage does not list other parrots.",
            whyNotBest: "NOT GIVEN is not correct because “world's only” gives direct evidence that no other parrots share this feature.",
          },
        ],
      },
    },
    {
      id: 2,
      questionNumber: 2,
      questionType: "TRUE_FALSE_NOT_GIVEN",
      rendererType: "SELECT",
      questionText: "Adult kākāpō produce chicks every year.",
      options: ["TRUE", "FALSE", "NOT GIVEN"],
      correctAnswer: "FALSE",
      evidence:
        "Kākāpō breed in summer and autumn, but only in years when food is plentiful.",
      explanationVi:
        "Câu hỏi nói chúng sinh sản mỗi năm, nhưng bài nói chỉ sinh sản vào những năm có nhiều thức ăn. Vì vậy đáp án là FALSE.",
      topic: "Animals & Conservation",
      subSkill: "Identifying factual contradiction",
      difficulty: "Band 5.5-6.5",
    },
    {
      id: 3,
      questionNumber: 3,
      questionType: "TRUE_FALSE_NOT_GIVEN",
      rendererType: "SELECT",
      questionText: "Adult male kākāpō bring food back to nesting females.",
      options: ["TRUE", "FALSE", "NOT GIVEN"],
      correctAnswer: "FALSE",
      evidence:
        "Males play no part in incubation or chick-rearing - females alone incubate eggs and feed the chicks.",
      explanationVi:
        "Bài đọc nói con đực không tham gia vào việc ấp trứng hoặc nuôi chim non. Vì vậy câu hỏi mâu thuẫn với bài.",
      topic: "Animals & Conservation",
      subSkill: "Identifying factual contradiction",
      difficulty: "Band 5.5-6.5",
    },
    {
  id: 4,
  questionNumber: 4,
  questionType: "TRUE_FALSE_NOT_GIVEN",
  rendererType: "SELECT",
  questionText:
    "Kākāpō usually live together in large groups.",
  options: ["TRUE", "FALSE", "NOT GIVEN"],
  correctAnswer: "FALSE",
  evidence:
    "Kākāpō are solitary birds and tend to occupy the same home range for many years.",
  evidenceText:
    "Kākāpō are solitary birds and tend to occupy the same home range for many years",
  displayEvidence:
    "Kākāpō are solitary birds and tend to occupy the same home range for many years.",
  explanationVi:
    "Câu hỏi nói kākāpō thường sống theo nhóm lớn, nhưng bài đọc nói chúng là loài sống đơn độc. Vì vậy đáp án là FALSE.",
  topic: "Animals & Conservation",
  subSkill: "Identifying factual contradiction",
  difficulty: "Band 5.5-6.5",
},
{
  id: 5,
  questionNumber: 5,
  questionType: "TRUE_FALSE_NOT_GIVEN",
  rendererType: "SELECT",
  questionText:
    "Kākāpō eat both plants and small animals.",
  options: ["TRUE", "FALSE", "NOT GIVEN"],
  correctAnswer: "FALSE",
  evidence:
    "They are entirely vegetarian, with their diet including the leaves, roots and bark of trees as well as bulbs, and fern fronds.",
  evidenceText:
    "They are entirely vegetarian",
  displayEvidence:
    "They are entirely vegetarian, with their diet including the leaves, roots and bark of trees as well as bulbs, and fern fronds.",
  explanationVi:
    "Câu hỏi nói kākāpō ăn cả thực vật và động vật nhỏ. Tuy nhiên bài đọc nói chúng hoàn toàn ăn thực vật, nên đáp án là FALSE.",
  topic: "Animals & Conservation",
  subSkill: "Identifying factual contradiction",
  difficulty: "Band 5.5-6.5",
},
{
  id: 6,
  questionNumber: 6,
  questionType: "TRUE_FALSE_NOT_GIVEN",
  rendererType: "SELECT",
  questionText:
    "Female kākāpō leave their nests because they need to search for food.",
  options: ["TRUE", "FALSE", "NOT GIVEN"],
  correctAnswer: "TRUE",
  evidence:
    "The female kākāpō has to spend long periods away from the nest searching for food.",
  evidenceText:
    "The female kākāpō has to spend long periods away from the nest searching for food",
  displayEvidence:
    "The female kākāpō has to spend long periods away from the nest searching for food.",
  explanationVi:
    "Bài đọc nói chim cái phải rời tổ trong thời gian dài để tìm thức ăn. Câu hỏi khớp với thông tin này, nên đáp án là TRUE.",
  topic: "Animals & Conservation",
  subSkill: "Identifying factual information",
  difficulty: "Band 5.5-6.5",
},
    {
      id: 7,
      questionNumber: 7,
      questionType: "SENTENCE_COMPLETION",
      rendererType: "TEXT_INPUT",
      questionText:
        "diet consists of fern fronds, various parts of a tree and ____.",
      correctAnswer: "bulbs",
      evidence:
        "They are entirely vegetarian, with their diet including the leaves, roots and bark of trees as well as bulbs, and fern fronds.",
      explanationVi:
        "Câu hỏi đã nhắc đến fern fronds và various parts of a tree. Thành phần còn lại là bulbs.",
      topic: "Animals & Conservation",
      subSkill: "Locating detail",
      difficulty: "Band 5.5-6.5",
    },
    {
      id: 8,
      questionNumber: 8,
      questionType: "SENTENCE_COMPLETION",
      rendererType: "TEXT_INPUT",
      questionText: "nests are created in ____ where eggs are laid.",
      correctAnswer: "soil",
      evidence:
        "The 1-4 eggs are laid in soil, which is repeatedly turned over before and during incubation.",
      explanationVi: "Bài đọc nói trứng được đẻ trong đất. Đáp án là soil.",
      topic: "Animals & Conservation",
      subSkill: "Locating detail",
      difficulty: "Band 5.5-6.5",
    },
    {
      id: 9,
      questionNumber: 9,
      questionType: "MULTIPLE_CHOICE",
      rendererType: "RADIO_GROUP",
      questionText: "What does the passage say about the way kākāpō move?",
      options: [
        "A. They can fly short distances when necessary.",
        "B. They climb trees and can make a controlled descent.",
        "C. They live only on the ground and rarely climb.",
        "D. They migrate between different forest areas every year.",
      ],
      correctAnswer: "B",
      evidence:
        "They forage on the ground and climb high into trees. They often leap from trees and flap their wings, but at best manage a controlled descent to the ground.",
      explanationVi:
        "Bài đọc nói kākāpō kiếm ăn trên mặt đất, leo cao lên cây, rồi có thể lao xuống và vỗ cánh để đáp xuống có kiểm soát. Vì vậy đáp án đúng là B.",
      topic: "Animals & Conservation",
      subSkill: "Understanding specific detail",
      difficulty: "Band 5.5-6.5",
    },
    {
      id: 10,
      questionNumber: 10,
      questionType: "YES_NO_NOT_GIVEN",
      rendererType: "SELECT",
      questionText:
        "The writer considers the kākāpō to be an important part of New Zealand's natural heritage.",
      options: ["YES", "NO", "NOT GIVEN"],
      correctAnswer: "YES",
      evidence:
        "The kākāpō is a nocturnal, flightless parrot that is critically endangered and one of New Zealand's unique treasures.",
      explanationVi:
        "Cụm 'one of New Zealand's unique treasures' cho thấy tác giả xem kākāpō là một phần quý giá của New Zealand. Vì vậy đáp án là YES.",
      topic: "Animals & Conservation",
      subSkill: "Identifying writer's view",
      difficulty: "Band 6.0-7.0",
    },
    {
      id: 11,
      questionNumber: 11,
      questionType: "YES_NO_NOT_GIVEN",
      rendererType: "SELECT",
      questionText:
        "The writer suggests that male kākāpō are responsible for feeding the chicks.",
      options: ["YES", "NO", "NOT GIVEN"],
      correctAnswer: "NO",
      evidence:
        "Males play no part in incubation or chick-rearing - females alone incubate eggs and feed the chicks.",
      explanationVi:
        "Câu hỏi nói con đực chịu trách nhiệm cho chim non ăn. Nhưng bài đọc nói con đực không tham gia ấp trứng hoặc nuôi con, còn con cái mới cho chim non ăn. Vì vậy đáp án là NO.",
      topic: "Animals & Conservation",
      subSkill: "Identifying writer's view",
      difficulty: "Band 6.0-7.0",
    },
    {
      id: 12,
      questionNumber: 12,
      questionType: "SUMMARY_COMPLETION",
      rendererType: "TEXT_INPUT",
      questionText:
        "The kākāpō is a large parrot with short wings and a pale, ____ face.",
      correctAnswer: "owl-like",
      evidence:
        "The kākāpō, also known as the owl parrot, is a large, forest-dwelling bird, with a pale owl-like face.",
      explanationVi:
        "Câu hỏi mô tả khuôn mặt của kākāpō. Bài đọc dùng cụm 'a pale owl-like face', nên đáp án là owl-like.",
      topic: "Animals & Conservation",
      subSkill: "Locating descriptive detail",
      difficulty: "Band 5.5-6.5",
    },
    {
      id: 13,
      questionNumber: 13,
      questionType: "SUMMARY_COMPLETION",
      rendererType: "TEXT_INPUT",
      questionText: "The bird may live for as long as ____ years.",
      correctAnswer: "100",
      evidence:
        "It is the world's only flightless parrot, and is also possibly one of the world's longest-living birds, with a reported lifespan of up to 100 years.",
      explanationVi:
        "Bài đọc nói tuổi thọ được ghi nhận có thể lên tới 100 năm. Vì vậy đáp án là 100.",
      topic: "Animals & Conservation",
      subSkill: "Locating numerical detail",
      difficulty: "Band 5.5-6.5",
    },
    {
  id: 14,
  questionNumber: 14,
  questionType: "MATCHING_HEADINGS",
  rendererType: "MATCHING_SELECT",
  questionText: "Paragraph A",
  correctAnswer: "i",
  evidence:
    "The kākāpō is a nocturnal, flightless parrot that is critically endangered and one of New Zealand's unique treasures.",
  explanationVi:
    "Đoạn A giới thiệu tổng quan về kākāpō, bao gồm loài, đặc điểm ngoại hình và tình trạng nguy cấp. Vì vậy heading phù hợp là 'A species profile and physical features'.",
  topic: "Animals & Conservation",
  subSkill: "Identifying paragraph main idea",
  difficulty: "Band 6.0-7.0",
},
{
  id: 15,
  questionNumber: 15,
  questionType: "MATCHING_HEADINGS",
  rendererType: "MATCHING_SELECT",
  questionText: "Paragraph B",
  correctAnswer: "ii",
  evidence:
    "Kākāpō are solitary birds and tend to occupy the same home range for many years. They forage on the ground and climb high into trees.",
  explanationVi:
    "Đoạn B nói về thói quen sống, cách di chuyển và chế độ ăn của kākāpō. Vì vậy heading phù hợp là 'Diet and movement habits'.",
  topic: "Animals & Conservation",
  subSkill: "Identifying paragraph main idea",
  difficulty: "Band 6.0-7.0",
},
{
  id: 16,
  questionNumber: 16,
  questionType: "MATCHING_HEADINGS",
  rendererType: "MATCHING_SELECT",
  questionText: "Paragraph C",
  correctAnswer: "iii",
  evidence:
    "Kākāpō breed in summer and autumn, but only in years when food is plentiful.",
  explanationVi:
    "Đoạn C tập trung vào việc sinh sản, vai trò của chim cái và sự dễ tổn thương của trứng/chim non trước động vật săn mồi. Vì vậy heading phù hợp là 'Breeding behaviour and vulnerability'.",
  topic: "Animals & Conservation",
  subSkill: "Identifying paragraph main idea",
  difficulty: "Band 6.0-7.0",
},

{
  id: 17,
  questionNumber: 17,
  questionType: "MULTIPLE_SELECTION",
  rendererType: "CHECKBOX_GROUP",
  questionText: "Kākāpō are unable to fly.",
  correctAnswer: "A",
  evidence:
    "It is the world's only flightless parrot.",
  explanationVi:
    "Bài đọc nói kākāpō là loài vẹt không bay duy nhất trên thế giới, nên lựa chọn A là đúng.",
  topic: "Animals & Conservation",
  subSkill: "Selecting multiple correct statements",
  difficulty: "Band 6.0-7.0",
},
{
  id: 18,
  questionNumber: 18,
  questionType: "MULTIPLE_SELECTION",
  rendererType: "CHECKBOX_GROUP",
  questionText: "Kākāpō only breed when food is plentiful.",
  correctAnswer: "C",
  evidence:
    "Kākāpō breed in summer and autumn, but only in years when food is plentiful.",
  explanationVi:
    "Bài đọc nói kākāpō chỉ sinh sản vào những năm thức ăn dồi dào, nên lựa chọn C là đúng.",
  topic: "Animals & Conservation",
  subSkill: "Selecting multiple correct statements",
  difficulty: "Band 6.0-7.0",
},
{
  id: 19,
  questionNumber: 19,
  questionType: "MULTIPLE_SELECTION",
  rendererType: "CHECKBOX_GROUP",
  questionText: "Conservation work includes intensive management.",
  correctAnswer: "F",
  evidence:
    "The female kākāpō has to spend long periods away from the nest searching for food, which leaves the unattended eggs and chicks particularly vulnerable to predators.",
  explanationVi:
    "Trong demo này, lựa chọn F được dùng để đại diện cho ý cần quản lý/bảo tồn tích cực vì trứng và chim non rất dễ bị tổn thương. Sau này khi passage đầy đủ hơn, evidence nên được thay bằng câu nói trực tiếp về conservation work.",
  topic: "Animals & Conservation",
  subSkill: "Selecting multiple correct statements",
  difficulty: "Band 6.0-7.0",
},

{
  id: 20,
  questionNumber: 20,
  questionType: "MATCHING_INFORMATION",
  rendererType: "MATCHING_TABLE",
  questionText: "a claim that the kākāpō has unusual physical features",
  correctAnswer: "A",
  evidence:
    "Up to 64 cm in length, it has predominantly yellow-green feathers, forward-facing eyes, a large grey beak, large blue feet, and relatively short wings and tail.",
  explanationVi:
    "Thông tin về các đặc điểm ngoại hình khác thường như mắt hướng về phía trước, mỏ lớn, chân xanh và cánh ngắn nằm ở đoạn A.",
  topic: "Animals & Conservation",
  subSkill: "Locating specific information",
  difficulty: "Band 6.0-7.0",
},
{
  id: 21,
  questionNumber: 21,
  questionType: "MATCHING_INFORMATION",
  rendererType: "MATCHING_TABLE",
  questionText: "information about how kākāpō move between trees and the ground",
  correctAnswer: "B",
  evidence:
    "They often leap from trees and flap their wings, but at best manage a controlled descent to the ground.",
  explanationVi:
    "Đoạn B mô tả cách kākāpō nhảy khỏi cây, vỗ cánh và chỉ có thể đáp xuống mặt đất một cách có kiểm soát.",
  topic: "Animals & Conservation",
  subSkill: "Locating specific information",
  difficulty: "Band 6.0-7.0",
},
{
  id: 22,
  questionNumber: 22,
  questionType: "MATCHING_INFORMATION",
  rendererType: "MATCHING_TABLE",
  questionText: "a reason why eggs and chicks are at risk",
  correctAnswer: "C",
  evidence:
    "The female kākāpō has to spend long periods away from the nest searching for food, which leaves the unattended eggs and chicks particularly vulnerable to predators.",
  explanationVi:
    "Đoạn C giải thích rằng chim mẹ phải rời tổ trong thời gian dài để kiếm ăn, khiến trứng và chim non không được trông coi và dễ bị động vật săn mồi tấn công.",
  topic: "Animals & Conservation",
  subSkill: "Locating specific information",
  difficulty: "Band 6.0-7.0",
},

    {
      id: 23,
      questionNumber: 23,
      questionType: "TABLE_COMPLETION",
      rendererType: "TEXT_INPUT",
      questionText: "Main diet type",
      correctAnswer: "vegetarian",
      evidence:
        "They are entirely vegetarian, with their diet including the leaves, roots and bark of trees as well as bulbs, and fern fronds.",
      explanationVi:
        "Bài đọc nói kākāpō hoàn toàn ăn thực vật, nên đáp án là vegetarian.",
      topic: "Animals & Conservation",
      subSkill: "Locating detail in descriptive information",
      difficulty: "Band 5.5-6.5",
    },
    {
      id: 24,
      questionNumber: 24,
      questionType: "TABLE_COMPLETION",
      rendererType: "TEXT_INPUT",
      questionText: "Maximum reported lifespan",
      correctAnswer: "100 years",
      evidence:
        "It is the world's only flightless parrot, and is also possibly one of the world's longest-living birds, with a reported lifespan of up to 100 years.",
      explanationVi:
        "Bài đọc nói tuổi thọ được ghi nhận lên tới 100 năm, nên đáp án là 100 years.",
      topic: "Animals & Conservation",
      subSkill: "Locating numerical detail",
      difficulty: "Band 5.5-6.5",
    },
    {
      id: 25,
      questionNumber: 25,
      questionType: "TABLE_COMPLETION",
      rendererType: "TEXT_INPUT",
      questionText: "Place where eggs are laid",
      correctAnswer: "soil",
      evidence:
        "The 1-4 eggs are laid in soil, which is repeatedly turned over before and during incubation.",
      explanationVi:
        "Bài đọc nói trứng được đẻ trong đất, nên đáp án là soil.",
      topic: "Animals & Conservation",
      subSkill: "Locating detail",
      difficulty: "Band 5.5-6.5",
    },
    {
  id: 26,
  questionNumber: 26,
  questionType: "MATCHING_FEATURES",
  rendererType: "MATCHING_TABLE",
  questionText: "incubate eggs and feed the chicks",
  correctAnswer: "B",
  evidence:
    "Males play no part in incubation or chick-rearing - females alone incubate eggs and feed the chicks.",
  evidenceText:
    "females alone incubate eggs and feed the chicks",
  displayEvidence:
    "Females alone incubate eggs and feed the chicks.",
  explanationVi:
    "Bài đọc nói chim cái tự ấp trứng và cho chim non ăn, nên đáp án là B.",
  topic: "Animals & Conservation",
  subSkill: "Matching features to referents",
  difficulty: "Band 6.0-7.0",
},
{
  id: 27,
  questionNumber: 27,
  questionType: "MATCHING_FEATURES",
  rendererType: "MATCHING_TABLE",
  questionText: "play no role in incubation or chick-rearing",
  correctAnswer: "A",
  evidence:
    "Males play no part in incubation or chick-rearing - females alone incubate eggs and feed the chicks.",
  evidenceText:
    "Males play no part in incubation or chick-rearing",
  displayEvidence:
    "Males play no part in incubation or chick-rearing.",
  explanationVi:
    "Bài đọc nói chim trống không tham gia ấp trứng hoặc nuôi chim non, nên đáp án là A.",
  topic: "Animals & Conservation",
  subSkill: "Matching features to referents",
  difficulty: "Band 6.0-7.0",
},
{
  id: 28,
  questionNumber: 28,
  questionType: "MATCHING_FEATURES",
  rendererType: "MATCHING_TABLE",
  questionText: "are left vulnerable when the female searches for food",
  correctAnswer: "C",
  evidence:
    "The female kākāpō has to spend long periods away from the nest searching for food, which leaves the unattended eggs and chicks particularly vulnerable to predators.",
  evidenceText:
    "leaves the unattended eggs and chicks particularly vulnerable to predators",
  displayEvidence:
    "This leaves the unattended eggs and chicks particularly vulnerable to predators.",
  explanationVi:
    "Khi chim cái rời tổ để kiếm ăn, trứng và chim non không được trông coi và dễ bị động vật săn mồi tấn công, nên đáp án là C.",
  topic: "Animals & Conservation",
  subSkill: "Matching features to referents",
  difficulty: "Band 6.0-7.0",
},

{
  id: 29,
  questionNumber: 29,
  questionType: "MATCHING_SENTENCE_ENDINGS",
  rendererType: "MATCHING_SELECT",
  questionText: "Kākāpō are considered unusual because they",
  correctAnswer: "A",
  evidence:
    "It is the world's only flightless parrot.",
  evidenceText:
    "It is the world's only flightless parrot",
  displayEvidence:
    "It is the world's only flightless parrot.",
  explanationVi:
    "Kākāpō đặc biệt vì là loài vẹt duy nhất trên thế giới không biết bay, nên phần kết thúc đúng là A.",
  topic: "Animals & Conservation",
  subSkill: "Matching sentence endings",
  difficulty: "Band 6.0-7.0",
},
{
  id: 30,
  questionNumber: 30,
  questionType: "MATCHING_SENTENCE_ENDINGS",
  rendererType: "MATCHING_SELECT",
  questionText: "Kākāpō only reproduce in years when",
  correctAnswer: "B",
  evidence:
    "Kākāpō breed in summer and autumn, but only in years when food is plentiful.",
  evidenceText:
    "only in years when food is plentiful",
  displayEvidence:
    "Kākāpō breed in summer and autumn, but only in years when food is plentiful.",
  explanationVi:
    "Bài đọc nói kākāpō chỉ sinh sản vào những năm có nhiều thức ăn, nên phần kết thúc đúng là B.",
  topic: "Animals & Conservation",
  subSkill: "Matching sentence endings",
  difficulty: "Band 6.0-7.0",
},
{
  id: 31,
  questionNumber: 31,
  questionType: "MATCHING_SENTENCE_ENDINGS",
  rendererType: "MATCHING_SELECT",
  questionText: "Eggs and chicks are vulnerable because",
  correctAnswer: "C",
  evidence:
    "The female kākāpō has to spend long periods away from the nest searching for food, which leaves the unattended eggs and chicks particularly vulnerable to predators.",
  evidenceText:
    "leaves the unattended eggs and chicks particularly vulnerable to predators",
  displayEvidence:
    "This leaves the unattended eggs and chicks particularly vulnerable to predators.",
  explanationVi:
    "Trứng và chim non dễ gặp nguy hiểm vì chim mẹ phải rời tổ để kiếm ăn, khiến chúng không được trông coi.",
  topic: "Animals & Conservation",
  subSkill: "Matching sentence endings",
  difficulty: "Band 6.0-7.0",
},


{
  id: 32,
  questionNumber: 32,
  questionType: "SHORT_ANSWER",
  rendererType: "TEXT_INPUT",
  questionText:
    "What type of bird is the kākāpō?",
  correctAnswer: "parrot",
  evidence:
    "The kākāpō is a nocturnal, flightless parrot that is critically endangered and one of New Zealand's unique treasures.",
  evidenceText:
    "The kākāpō is a nocturnal, flightless parrot",
  displayEvidence:
    "The kākāpō is a nocturnal, flightless parrot.",
  explanationVi:
    "Câu hỏi hỏi kākāpō là loại chim gì. Bài đọc nói nó là một loài vẹt, nên đáp án là parrot.",
  topic: "Animals & Conservation",
  subSkill: "Answering short factual questions",
  difficulty: "Band 5.5-6.5",
},
{
  id: 33,
  questionNumber: 33,
  questionType: "SHORT_ANSWER",
  rendererType: "TEXT_INPUT",
  questionText:
    "What do female kākāpō leave the nest to look for?",
  correctAnswer: "food",
  evidence:
    "The female kākāpō has to spend long periods away from the nest searching for food.",
  evidenceText:
    "searching for food",
  displayEvidence:
    "The female kākāpō has to spend long periods away from the nest searching for food.",
  explanationVi:
    "Bài đọc nói chim cái rời tổ để tìm thức ăn. Vì vậy đáp án là food.",
  topic: "Animals & Conservation",
  subSkill: "Answering short factual questions",
  difficulty: "Band 5.5-6.5",
},

{
  id: 34,
  questionNumber: 34,
  questionType: "FLOW_CHART_COMPLETION",
  rendererType: "TEXT_INPUT",
  questionText: "Kākāpō forage on the ____.",
  correctAnswer: "ground",
  evidence:
    "They forage on the ground and climb high into trees.",
  evidenceText:
    "They forage on the ground",
  displayEvidence:
    "They forage on the ground and climb high into trees.",
  explanationVi:
    "Bài đọc nói kākāpō kiếm ăn trên mặt đất. Vì vậy đáp án là ground.",
  topic: "Animals & Conservation",
  subSkill: "Following a sequence of information",
  difficulty: "Band 5.5-6.5",
},
{
  id: 35,
  questionNumber: 35,
  questionType: "FLOW_CHART_COMPLETION",
  rendererType: "TEXT_INPUT",
  questionText: "They climb high into ____.",
  correctAnswer: "trees",
  evidence:
    "They forage on the ground and climb high into trees.",
  evidenceText:
    "climb high into trees",
  displayEvidence:
    "They forage on the ground and climb high into trees.",
  explanationVi:
    "Bài đọc nói chúng leo cao lên cây. Vì vậy đáp án là trees.",
  topic: "Animals & Conservation",
  subSkill: "Following a sequence of information",
  difficulty: "Band 5.5-6.5",
},
{
  id: 36,
  questionNumber: 36,
  questionType: "FLOW_CHART_COMPLETION",
  rendererType: "TEXT_INPUT",
  questionText: "They make a controlled ____ to the ground.",
  correctAnswer: "descent",
  evidence:
    "They often leap from trees and flap their wings, but at best manage a controlled descent to the ground.",
  evidenceText:
    "manage a controlled descent to the ground",
  displayEvidence:
    "They often leap from trees and flap their wings, but at best manage a controlled descent to the ground.",
  explanationVi:
    "Bài đọc nói chúng chỉ có thể đáp xuống mặt đất một cách có kiểm soát. Từ cần điền là descent.",
  topic: "Animals & Conservation",
  subSkill: "Following a sequence of information",
  difficulty: "Band 5.5-6.5",
},

{
  id: 37,
  questionNumber: 37,
  questionType: "DIAGRAM_LABELING",
  rendererType: "TEXT_INPUT",
  questionText: "Face shape",
  correctAnswer: "owl-like",
  evidence:
    "The kākāpō, also known as the owl parrot, is a large, forest-dwelling bird, with a pale owl-like face.",
  evidenceText: "with a pale owl-like face",
  displayEvidence:
    "The kākāpō is a large, forest-dwelling bird, with a pale owl-like face.",
  explanationVi:
    "Bài đọc mô tả kākāpō có khuôn mặt giống cú, nên đáp án là owl-like.",
  topic: "Animals & Conservation",
  subSkill: "Labelling a diagram from descriptive detail",
  difficulty: "Band 5.5-6.5",
},
{
  id: 38,
  questionNumber: 38,
  questionType: "DIAGRAM_LABELING",
  rendererType: "TEXT_INPUT",
  questionText: "Beak colour",
  correctAnswer: "grey",
  evidence:
    "Up to 64 cm in length, it has predominantly yellow-green feathers, forward-facing eyes, a large grey beak, large blue feet, and relatively short wings and tail.",
  evidenceText: "a large grey beak",
  displayEvidence: "It has a large grey beak.",
  explanationVi:
    "Bài đọc nói kākāpō có mỏ lớn màu xám, nên đáp án là grey.",
  topic: "Animals & Conservation",
  subSkill: "Labelling a diagram from descriptive detail",
  difficulty: "Band 5.5-6.5",
},
{
  id: 39,
  questionNumber: 39,
  questionType: "DIAGRAM_LABELING",
  rendererType: "TEXT_INPUT",
  questionText: "Feet colour",
  correctAnswer: "blue",
  evidence:
    "Up to 64 cm in length, it has predominantly yellow-green feathers, forward-facing eyes, a large grey beak, large blue feet, and relatively short wings and tail.",
  evidenceText: "large blue feet",
  displayEvidence: "It has large blue feet.",
  explanationVi:
    "Bài đọc nói kākāpō có bàn chân lớn màu xanh, nên đáp án là blue.",
  topic: "Animals & Conservation",
  subSkill: "Labelling a diagram from descriptive detail",
  difficulty: "Band 5.5-6.5",
},

  ],

  questionGroups: [
    {
  id: "tfng-section",
  title: "Questions 1-6",
  questionType: "TRUE_FALSE_NOT_GIVEN",
  rendererType: "SELECT",
  instruction:
    "Do the following statements agree with the information given in the reading passage?",
  answerRule: [
    {
      label: "TRUE",
      meaning: "if the statement agrees with the information",
    },
    {
      label: "FALSE",
      meaning: "if the statement contradicts the information",
    },
    {
      label: "NOT GIVEN",
      meaning: "if there is no information on this",
    },
  ],
  questionIds: [1, 2, 3, 4, 5, 6],
  targetId: "tfng-section",
  shouldHighlightSingleQuestion: true,
},
    {
      id: "completion-section",
      title: "Questions 7-8",
      questionType: "SENTENCE_COMPLETION",
      rendererType: "TEXT_INPUT",
      instruction:
        "Complete the sentences below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
      questionIds: [7, 8],
      targetId: "completion-section",
      shouldHighlightSingleQuestion: true,
    },
    {
      id: "multiple-choice-section",
      title: "Question 9",
      questionType: "MULTIPLE_CHOICE",
      rendererType: "RADIO_GROUP",
      instruction: "Choose the correct letter, A, B, C or D.",
      questionIds: [9],
      targetId: "multiple-choice-section",
      shouldHighlightSingleQuestion: true,
    },
    {
      id: "ynng-section",
      title: "Questions 10-11",
      questionType: "YES_NO_NOT_GIVEN",
      rendererType: "SELECT",
      instruction:
        "Do the following statements agree with the claims of the writer in the reading passage?",
      answerRule: [
        {
          label: "YES",
          meaning: "if the statement agrees with the claims of the writer",
        },
        {
          label: "NO",
          meaning: "if the statement contradicts the claims of the writer",
        },
        {
          label: "NOT GIVEN",
          meaning:
            "if it is impossible to say what the writer thinks about this",
        },
      ],
      questionIds: [10, 11],
      targetId: "ynng-section",
      shouldHighlightSingleQuestion: true,
    },
    {
  id: "summary-completion-section",
  title: "Questions 12-13",
  questionType: "SUMMARY_COMPLETION",
  rendererType: "TEXT_INPUT",
  instruction:
    "Complete the summary below. Choose ONE WORD AND/OR A NUMBER from the passage for each answer.",
  questionIds: [12, 13],
  targetId: "summary-completion-section",
  shouldHighlightSingleQuestion: true,
  summary: {
    textBefore:
      "The kākāpō is a rare New Zealand bird with several unusual physical features. It is a large parrot with short wings and a pale, ",
    blanks: [
      {
        questionId: 12,
        textAfter:
          " face. It is also thought to be one of the longest-living birds in the world and may live for as long as ",
      },
      {
        questionId: 13,
        textAfter: " years.",
      },
    ],
  },
},
    {
  id: "matching-headings-section",
  title: "Questions 14-16",
  questionType: "MATCHING_HEADINGS",
  rendererType: "MATCHING_SELECT",
  instruction:
    "Choose the correct heading for each paragraph from the list of headings below.",
  questionIds: [14, 15, 16],
  targetId: "matching-headings-section",
  shouldHighlightSingleQuestion: false,
  options: [
    { value: "i", label: "A species profile and physical features" },
    { value: "ii", label: "Diet and movement habits" },
    { value: "iii", label: "Breeding behaviour and vulnerability" },
    { value: "iv", label: "The impact of human arrival" },
    { value: "v", label: "Early conservation failure" },
    { value: "vi", label: "Modern recovery efforts" },
  ],
  items: [
    { questionId: 14, label: "Paragraph A" },
    { questionId: 15, label: "Paragraph B" },
    { questionId: 16, label: "Paragraph C" },
  ],
},
    {
  id: "multiple-selection-section",
  title: "Questions 17-19",
  questionType: "MULTIPLE_SELECTION",
  rendererType: "CHECKBOX_GROUP",
  instruction: "Which THREE of the following are mentioned in the passage?",
  questionIds: [17, 18, 19],
  targetId: "multiple-selection-section",
  shouldHighlightSingleQuestion: false,
  options: [
    { value: "A", label: "Kākāpō are unable to fly." },
    { value: "B", label: "Kākāpō males help females feed the chicks." },
    { value: "C", label: "Kākāpō only breed when food is plentiful." },
    { value: "D", label: "Introduced predators contributed to their decline." },
    { value: "E", label: "Kākāpō live mainly in large urban parks." },
    { value: "F", label: "Conservation work includes intensive management." },
  ],
},
    {
  id: "matching-information-section",
  title: "Questions 20-22",
  questionType: "MATCHING_INFORMATION",
  rendererType: "MATCHING_TABLE",
  instruction:
    "Which paragraph contains the following information? Write the correct letter A-C in boxes 20-22 on your answer sheet.",
  questionIds: [20, 21, 22],
  targetId: "matching-information-section",
  shouldHighlightSingleQuestion: false,
  options: [
    { value: "A", label: "Paragraph A" },
    { value: "B", label: "Paragraph B" },
    { value: "C", label: "Paragraph C" },
  ],
  items: [
    {
      questionId: 20,
      label: "a claim that the kākāpō has unusual physical features",
    },
    {
      questionId: 21,
      label: "information about how kākāpō move between trees and the ground",
    },
    {
      questionId: 22,
      label: "a reason why eggs and chicks are at risk",
    },
  ],
},

{
  id: "table-completion-section",
  title: "Questions 23-25",
  questionType: "TABLE_COMPLETION",
  rendererType: "TEXT_INPUT",
  instruction:
    "Complete the table below. Choose NO MORE THAN TWO WORDS AND/OR A NUMBER from the passage for each answer.",
  questionIds: [23, 24, 25],
  targetId: "table-completion-section",
  shouldHighlightSingleQuestion: true,
  table: {
    columns: ["Feature", "Information from the passage"],
    rows: [
      {
        cells: ["Diet", "Kākāpō are entirely {{23}}"],
      },
      {
        cells: ["Lifespan", "They may live for up to {{24}}"],
      },
      {
        cells: ["Breeding", "The eggs are laid in {{25}}"],
      },
    ],
  },
},

{
  id: "matching-features-section",
  title: "Questions 26-28",
  questionType: "MATCHING_FEATURES",
  rendererType: "MATCHING_TABLE",
  instruction:
    "Match each statement with the correct group. Write the correct letter A-C in boxes 26-28 on your answer sheet.",
  questionIds: [26, 27, 28],
  targetId: "matching-features-section",
  shouldHighlightSingleQuestion: false,
  options: [
    { value: "A", label: "Male kākāpō" },
    { value: "B", label: "Female kākāpō" },
    { value: "C", label: "Eggs and chicks" },
  ],
  items: [
    {
      questionId: 26,
      label: "incubate eggs and feed the chicks",
    },
    {
      questionId: 27,
      label: "play no role in incubation or chick-rearing",
    },
    {
      questionId: 28,
      label: "are left vulnerable when the female searches for food",
    },
  ],
},


{
  id: "matching-sentence-endings-section",
  title: "Questions 29-31",
  questionType: "MATCHING_SENTENCE_ENDINGS",
  rendererType: "MATCHING_SELECT",
  instruction:
    "Complete each sentence with the correct ending, A-F, below. Write the correct letter A-F in boxes 29-31 on your answer sheet.",
  questionIds: [29, 30, 31],
  targetId: "matching-sentence-endings-section",
  shouldHighlightSingleQuestion: false,
  options: [
    { value: "A", label: "are unable to fly." },
    { value: "B", label: "food is plentiful." },
    { value: "C", label: "the female must leave the nest to find food." },
    { value: "D", label: "they migrate to warmer areas." },
    { value: "E", label: "males feed the chicks." },
    { value: "F", label: "they live mainly in urban parks." },
  ],
  items: [
    {
      questionId: 29,
      label: "Kākāpō are considered unusual because they",
    },
    {
      questionId: 30,
      label: "Kākāpō only reproduce in years when",
    },
    {
      questionId: 31,
      label: "Eggs and chicks are vulnerable because",
    },
  ],
},


{
  id: "short-answer-section",
  title: "Questions 32-33",
  questionType: "SHORT_ANSWER",
  rendererType: "TEXT_INPUT",
  instruction:
    "Answer the questions below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
  questionIds: [32, 33],
  targetId: "short-answer-section",
  shouldHighlightSingleQuestion: true,
},


{
  id: "flow-chart-completion-section",
  title: "Questions 34-36",
  questionType: "FLOW_CHART_COMPLETION",
  rendererType: "TEXT_INPUT",
  instruction:
    "Complete the flow-chart below. Choose ONE WORD ONLY from the passage for each answer.",
  questionIds: [34, 35, 36],
  targetId: "flow-chart-completion-section",
  shouldHighlightSingleQuestion: true,
  table: {
    columns: ["Kākāpō movement sequence"],
    rows: [
      {
        cells: ["Forage on the {{34}}"],
      },
      {
        cells: ["Climb high into {{35}}"],
      },
      {
        cells: ["Leap from trees and make a controlled {{36}}"],
      },
    ],
  },
},

{
  id: "diagram-labeling-section",
  title: "Questions 37-39",
  questionType: "DIAGRAM_LABELING",
  rendererType: "TEXT_INPUT",
  instruction:
    "Label the diagram below. Choose ONE WORD ONLY from the passage for each answer.",
  questionIds: [37, 38, 39],
  targetId: "diagram-labeling-section",
  shouldHighlightSingleQuestion: true,
  items: [
    { questionId: 37, label: "Face shape" },
    { questionId: 38, label: "Beak colour" },
    { questionId: 39, label: "Feet colour" },
  ],
},

  ] 
} satisfies ReadingLesson;

export const kakapoQuestionNavigatorItems =
  kakapoReadingDemo.questionGroups.flatMap((group) =>
    group.questionIds.map((questionId) => ({
      id: questionId,
      targetId: group.targetId,
      highlightQuestionId: group.shouldHighlightSingleQuestion
        ? questionId
        : undefined,
    })),
  ) satisfies QuestionNavigatorItem[];