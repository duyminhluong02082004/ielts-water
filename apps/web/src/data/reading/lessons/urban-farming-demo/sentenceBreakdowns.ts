import type { SentenceBreakdownV2 } from "../../../../types/readingStudy.types";

export const urbanFarmingSentenceBreakdowns: SentenceBreakdownV2[] = [
  {
    id: "urban-sb-p1-1",
    passageNumber: 1,
    paragraphId: "urban-p1",
    original:
      "Urban farming has become increasingly popular in many large cities.",
    simpleEnglish:
      "Urban farming is becoming more and more popular in big cities.",
    vietnamese:
      "Nông nghiệp đô thị đang ngày càng trở nên phổ biến ở nhiều thành phố lớn.",
    chunks: [
      { text: "Urban farming", meaningVi: "Nông nghiệp đô thị" },
      {
        text: "has become increasingly popular",
        meaningVi: "đã ngày càng trở nên phổ biến",
      },
      { text: "in many large cities", meaningVi: "ở nhiều thành phố lớn" },
    ],
    grammarSkeleton: "Subject + has become + adverb + adjective + prepositional phrase.",
    readingFunction:
      "This opening sentence introduces the topic and signals a rising trend.",
    readingFunctionVi:
      "Câu mở đầu giới thiệu chủ đề và báo hiệu một xu hướng đang gia tăng.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "urban-sb-p1-2",
    passageNumber: 1,
    paragraphId: "urban-p1",
    original:
      "Supporters argue that growing food on rooftops, balconies and unused land can reduce transport emissions and reconnect residents with nature.",
    simpleEnglish:
      "People who support urban farming say that growing food on rooftops, balconies, and empty land can lower transport pollution and help people feel closer to nature.",
    vietnamese:
      "Những người ủng hộ cho rằng việc trồng thực phẩm trên mái nhà, ban công và đất bỏ hoang có thể giảm khí thải vận chuyển và giúp cư dân kết nối lại với thiên nhiên.",
    practiceHelpEn:
      "This sentence has two parts: first a list of examples introduced by the verb 'growing', then two benefits joined by 'and'. Notice how the sentence structure signals that a list is coming.",
    practiceHelpVi:
      "Câu này có hai phần: đầu tiên là một danh sách ví dụ được giới thiệu bằng động từ 'growing', sau đó là hai lợi ích được nối bằng 'and'. Chú ý cách cấu trúc câu báo hiệu một danh sách sắp xuất hiện.",
    chunks: [
      { text: "Supporters argue", meaningVi: "Những người ủng hộ lập luận" },
      {
        text: "that growing food on rooftops, balconies and unused land",
        meaningVi: "rằng việc trồng thực phẩm trên mái nhà, ban công và đất bỏ hoang",
      },
      {
        text: "can reduce transport emissions",
        meaningVi: "có thể giảm khí thải vận chuyển",
      },
      {
        text: "and reconnect residents with nature",
        meaningVi: "và giúp cư dân kết nối lại với thiên nhiên",
      },
    ],
    grammarSkeleton:
      "Subject + verb + that-clause (subject + modal + verb 1 + object 1 + and + verb 2 + object 2).",
    readingFunction:
      "This sentence lists the two key benefits supporters use to justify urban farming — the core claim the rest of the passage responds to.",
    readingFunctionVi:
      "Câu này liệt kê hai lợi ích chính mà người ủng hộ dùng để biện minh cho urban farming — luận điểm cốt lõi mà phần còn lại của bài phản hồi.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "urban-sb-p2-1",
    passageNumber: 1,
    paragraphId: "urban-p2",
    original: "However, urban farming cannot replace conventional agriculture.",
    simpleEnglish:
      "But urban farming is not able to take the place of traditional farming.",
    vietnamese:
      "Tuy nhiên, nông nghiệp đô thị không thể thay thế nông nghiệp truyền thống.",
    chunks: [
      { text: "However,", meaningVi: "Tuy nhiên," },
      {
        text: "urban farming cannot replace",
        meaningVi: "nông nghiệp đô thị không thể thay thế",
      },
      { text: "conventional agriculture", meaningVi: "nông nghiệp truyền thống" },
    ],
    grammarSkeleton: "Linking word + subject + modal negative + verb + object.",
    readingFunction:
      "This sentence signals a turn from the previous paragraph's optimism to a critical counter-argument.",
    readingFunctionVi:
      "Câu này báo hiệu sự chuyển hướng từ sự lạc quan của đoạn trước sang một lập luận phản biện.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "urban-sb-p2-2",
    passageNumber: 1,
    paragraphId: "urban-p2",
    original:
      "City plots are usually small, soil quality can be poor, and high property prices make large-scale food production difficult.",
    simpleEnglish:
      "City land is usually small, the soil can be low quality, and expensive property makes it hard to grow food on a large scale.",
    vietnamese:
      "Lô đất trong thành phố thường nhỏ, chất lượng đất có thể kém, và giá bất động sản cao khiến việc sản xuất lương thực quy mô lớn trở nên khó khăn.",
    practiceHelpEn:
      "This long sentence presents three separate limitations in parallel. Read each clause independently and notice how commas and 'and' separate the ideas.",
    practiceHelpVi:
      "Câu dài này trình bày song song ba hạn chế riêng biệt. Hãy đọc từng mệnh đề độc lập và chú ý cách dấu phẩy cùng 'and' phân tách các ý.",
    chunks: [
      { text: "City plots are usually small,", meaningVi: "Lô đất trong thành phố thường nhỏ," },
      { text: "soil quality can be poor,", meaningVi: "chất lượng đất có thể kém," },
      {
        text: "and high property prices make large-scale food production difficult",
        meaningVi: "và giá bất động sản cao khiến việc sản xuất lương thực quy mô lớn trở nên khó khăn",
      },
    ],
    grammarSkeleton:
      "Three clauses joined by commas and 'and'; the last uses make + object + adjective.",
    readingFunction:
      "This sentence packs three separate limitations into one sentence — each clause answers a different sentence-completion question later.",
    readingFunctionVi:
      "Câu này gói gọn ba giới hạn riêng biệt trong một câu — mỗi mệnh đề trả lời cho một câu hỏi điền từ khác nhau ở phần sau.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "urban-sb-p3-1",
    passageNumber: 1,
    paragraphId: "urban-p3",
    original:
      "Despite these limitations, schools and community groups often use urban farms as educational spaces.",
    simpleEnglish:
      "Even with these problems, schools and community groups often use urban farms to teach people.",
    vietnamese:
      "Dù có những hạn chế này, trường học và các nhóm cộng đồng vẫn thường sử dụng các trang trại đô thị như không gian giáo dục.",
    practiceHelpEn:
      "This sentence pivots from the criticism just made to a positive example, introduced by 'Despite these limitations.' Notice who is named as using urban farms, and how the sentence structure completes with a prepositional phrase.",
    practiceHelpVi:
      "Câu này chuyển từ lời phê bình vừa nêu sang một ví dụ tích cực, được mở đầu bằng 'Despite these limitations.' Hãy chú ý ai được nêu tên là người sử dụng các trang trại đô thị, và cách câu hoàn chỉnh bằng một cụm giới từ.",
    chunks: [
      { text: "Despite these limitations,", meaningVi: "Dù có những hạn chế này," },
      { text: "schools and community groups", meaningVi: "trường học và các nhóm cộng đồng" },
      {
        text: "often use urban farms as educational spaces",
        meaningVi: "vẫn thường sử dụng các trang trại đô thị như không gian giáo dục",
      },
    ],
    grammarSkeleton:
      "Despite + noun phrase, + subject + adverb + verb + object + as + noun phrase.",
    readingFunction:
      "This sentence pivots the passage from limitation to a concrete positive use, introducing the final paragraph's main idea.",
    readingFunctionVi:
      "Câu này chuyển bài đọc từ giới hạn sang một cách sử dụng tích cực cụ thể, mở đầu ý chính của đoạn cuối.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "urban-sb-p3-2",
    passageNumber: 1,
    paragraphId: "urban-p3",
    original:
      "Students can learn where food comes from and why sustainable consumption matters.",
    simpleEnglish:
      "Students can learn where their food comes from and why consuming sustainably is important.",
    vietnamese:
      "Học sinh có thể học được thực phẩm đến từ đâu và tại sao việc tiêu dùng bền vững lại quan trọng.",
    practiceHelpEn:
      "This closing sentence joins two question-word clauses with 'and' — one explains where something originates, the other explains why a certain practice matters. Notice the parallel 'where...' / 'why...' structure.",
    practiceHelpVi:
      "Câu kết này nối hai mệnh đề bắt đầu bằng từ để hỏi bằng 'and' — một mệnh đề giải thích nguồn gốc của một thứ, mệnh đề còn lại giải thích lý do một thực hành nào đó quan trọng. Hãy chú ý cấu trúc song song 'where...' / 'why...'.",
    chunks: [
      { text: "Students can learn", meaningVi: "Học sinh có thể học được" },
      { text: "where food comes from", meaningVi: "thực phẩm đến từ đâu" },
      {
        text: "and why sustainable consumption matters",
        meaningVi: "và tại sao việc tiêu dùng bền vững lại quan trọng",
      },
    ],
    grammarSkeleton:
      "Subject + modal + verb + two indirect wh-question clauses joined by 'and'.",
    readingFunction:
      "This closing sentence summarizes the educational takeaway the passage ends on.",
    readingFunctionVi:
      "Câu kết này tóm tắt thông điệp giáo dục mà bài đọc muốn để lại.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
];
