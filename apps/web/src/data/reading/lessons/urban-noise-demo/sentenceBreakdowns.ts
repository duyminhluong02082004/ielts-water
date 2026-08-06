import type { SentenceBreakdownV2 } from "../../../../types/readingStudy.types";

export const urbanNoiseSentenceBreakdowns: SentenceBreakdownV2[] = [
  {
    id: "noise-sb-p1-1",
    passageNumber: 1,
    paragraphId: "noise-p1",
    original:
      "Modern cities have grown considerably louder over the past few decades, as traffic, construction, and dense populations combine to create a near-constant backdrop of sound.",
    simpleEnglish:
      "Cities have become much louder in recent decades because traffic, construction, and crowded populations together create sound that almost never stops.",
    vietnamese:
      "Các thành phố hiện đại đã trở nên ồn ào hơn nhiều trong vài thập kỷ qua vì giao thông, xây dựng và dân số đông đúc cùng nhau tạo ra âm thanh gần như không bao giờ ngừng.",
    chunks: [
      {
        text: "Modern cities have grown considerably louder over the past few decades,",
        meaningVi: "Các thành phố hiện đại đã trở nên ồn ào hơn đáng kể trong vài thập kỷ qua,",
      },
      {
        text: "as traffic, construction, and dense populations combine",
        meaningVi: "khi giao thông, xây dựng và dân số đông đúc kết hợp lại",
      },
      {
        text: "to create a near-constant backdrop of sound",
        meaningVi: "để tạo ra một nền âm thanh gần như liên tục",
      },
    ],
    grammarSkeleton:
      "Subject + have + past participle + adverb + comparative adjective, as-clause (subject + verb + to-infinitive).",
    readingFunction:
      "This opening sentence establishes the factual trend the whole passage responds to.",
    readingFunctionVi:
      "Câu mở đầu này nêu ra xu hướng thực tế mà toàn bộ bài đọc sẽ phản hồi.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "noise-sb-p1-2",
    passageNumber: 1,
    paragraphId: "noise-p1",
    original:
      "Increasingly, however, psychologists and public health researchers argue that chronic noise exposure affects both the body and the mind in ways that deserve far more attention than they currently receive.",
    simpleEnglish:
      "More and more, though, psychologists and public health researchers say that long-term noise exposure affects both the body and the mind more seriously than people currently realise.",
    vietnamese:
      "Tuy nhiên, ngày càng có nhiều nhà tâm lý học và nhà nghiên cứu sức khỏe cộng đồng cho rằng việc phơi nhiễm tiếng ồn kéo dài ảnh hưởng đến cả cơ thể lẫn tâm trí theo những cách cần được chú ý nhiều hơn hiện tại.",
    chunks: [
      { text: "Increasingly, however,", meaningVi: "Tuy nhiên, ngày càng nhiều," },
      {
        text: "psychologists and public health researchers argue",
        meaningVi: "các nhà tâm lý học và nghiên cứu sức khỏe cộng đồng lập luận",
      },
      {
        text: "that chronic noise exposure affects both the body and the mind",
        meaningVi: "rằng phơi nhiễm tiếng ồn kéo dài ảnh hưởng đến cả cơ thể và tâm trí",
      },
      {
        text: "in ways that deserve far more attention than they currently receive",
        meaningVi: "theo những cách xứng đáng được chú ý nhiều hơn hẳn so với hiện tại",
      },
    ],
    grammarSkeleton:
      "Adverb + linking word + subject + verb + that-clause + relative clause (that deserve...).",
    readingFunction:
      "This is the passage's thesis statement — the claim every later paragraph supports.",
    readingFunctionVi: "Đây là luận điểm chính của bài đọc — điều mà mọi đoạn sau đều làm rõ.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "noise-sb-p2-1",
    passageNumber: 1,
    paragraphId: "noise-p2",
    original:
      "The brain triggers the release of hormones such as cortisol, while heart rate and blood pressure rise sharply.",
    simpleEnglish:
      "The brain causes hormones like cortisol to be released, while heart rate and blood pressure increase quickly.",
    vietnamese:
      "Não bộ kích hoạt việc giải phóng các hormone như cortisol, trong khi nhịp tim và huyết áp tăng nhanh.",
    practiceHelpEn:
      "This sentence describes two reactions occurring together. Use 'while' to separate the process in the first clause from the changes reported in the second.",
    practiceHelpVi:
      "Câu này mô tả hai phản ứng xảy ra đồng thời. Hãy dựa vào 'while' để tách quá trình ở mệnh đề đầu khỏi những thay đổi được nêu ở mệnh đề sau.",
    chunks: [
      {
        text: "The brain triggers the release of hormones such as cortisol,",
        meaningVi: "Não bộ kích hoạt việc giải phóng các hormone như cortisol,",
      },
      {
        text: "while heart rate and blood pressure rise sharply",
        meaningVi: "trong khi nhịp tim và huyết áp tăng mạnh",
      },
    ],
    grammarSkeleton: "Subject + verb + object, while-clause (subject + verb + adverb).",
    readingFunction:
      "This sentence explains the specific physiological mechanism the paragraph is built around.",
    readingFunctionVi: "Câu này giải thích cơ chế sinh lý cụ thể mà cả đoạn văn xoay quanh.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "noise-sb-p2-2",
    passageNumber: 1,
    paragraphId: "noise-p2",
    original:
      "Crucially, this physiological reaction does not require someone to be fully awake or consciously irritated; studies show that traffic noise can raise stress hormone levels and disturb the natural rhythm of sleep even in people who do not wake up or later remember being disturbed.",
    simpleEnglish:
      "Importantly, this bodily reaction can happen even if a person is not fully awake or consciously annoyed; research shows traffic noise can raise stress hormones and disturb sleep even in people who never wake up or remember being disturbed.",
    vietnamese:
      "Quan trọng là, phản ứng sinh lý này không đòi hỏi người đó phải hoàn toàn tỉnh táo hay có ý thức khó chịu; các nghiên cứu cho thấy tiếng ồn giao thông có thể làm tăng hormone căng thẳng và làm gián đoạn nhịp giấc ngủ tự nhiên, ngay cả ở những người không thức dậy hay không nhớ là đã bị làm phiền.",
    chunks: [
      {
        text: "Crucially, this physiological reaction does not require someone to be fully awake or consciously irritated;",
        meaningVi:
          "Quan trọng là, phản ứng sinh lý này không đòi hỏi người đó phải hoàn toàn tỉnh táo hay có ý thức khó chịu;",
      },
      {
        text: "studies show that traffic noise can raise stress hormone levels",
        meaningVi: "các nghiên cứu cho thấy tiếng ồn giao thông có thể làm tăng nồng độ hormone căng thẳng",
      },
      {
        text: "and disturb the natural rhythm of sleep",
        meaningVi: "và làm gián đoạn nhịp sinh học tự nhiên của giấc ngủ",
      },
      {
        text: "even in people who do not wake up or later remember being disturbed",
        meaningVi: "ngay cả ở những người không thức dậy hoặc sau này không nhớ là đã bị làm phiền",
      },
    ],
    grammarSkeleton:
      "Adverb + subject + negative verb + object; subject + verb + that-clause (verb 1 + and + verb 2), even in + relative clause.",
    readingFunction:
      "This sentence extends the paragraph's claim with a surprising, memorable detail that strengthens the argument.",
    readingFunctionVi:
      "Câu này mở rộng luận điểm của đoạn bằng một chi tiết bất ngờ, dễ nhớ, giúp củng cố lập luận.",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "noise-sb-p3-1",
    passageNumber: 1,
    paragraphId: "noise-p3",
    original:
      "Processing unwanted sound increases cognitive load, leaving less attention available for tasks such as reading or problem-solving.",
    simpleEnglish:
      "Dealing with unwanted noise increases mental effort, which leaves less attention for tasks like reading or solving problems.",
    vietnamese:
      "Việc xử lý âm thanh không mong muốn làm tăng tải nhận thức, khiến còn ít sự chú ý hơn cho các nhiệm vụ như đọc hoặc giải quyết vấn đề.",
    chunks: [
      {
        text: "Processing unwanted sound increases cognitive load,",
        meaningVi: "Việc xử lý âm thanh không mong muốn làm tăng tải nhận thức,",
      },
      { text: "leaving less attention available", meaningVi: "khiến còn ít sự chú ý hơn" },
      {
        text: "for tasks such as reading or problem-solving",
        meaningVi: "cho các nhiệm vụ như đọc hoặc giải quyết vấn đề",
      },
    ],
    grammarSkeleton:
      "Subject (gerund phrase) + verb + object, present participle clause (leaving...) + for + noun phrase.",
    readingFunction:
      "This sentence introduces the paragraph's key concept (cognitive load) before the supporting evidence.",
    readingFunctionVi: "Câu này giới thiệu khái niệm chính của đoạn (tải nhận thức) trước khi đưa ra bằng chứng.",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "noise-sb-p3-2",
    passageNumber: 1,
    paragraphId: "noise-p3",
    original:
      "This effect is not merely theoretical: several studies of schoolchildren attending schools near busy roads or airports have found measurably weaker reading scores and slower memory recall compared with children at quieter schools, even after accounting for differences in family income and school resources.",
    simpleEnglish:
      "This is not just a theory: several studies of schoolchildren at schools near busy roads or airports found clearly weaker reading scores and slower memory compared with children at quieter schools, even after considering differences in family income and school resources.",
    vietnamese:
      "Tác động này không chỉ là lý thuyết: một số nghiên cứu về học sinh theo học tại các trường gần đường lớn hoặc sân bay đã phát hiện điểm đọc hiểu thấp hơn rõ rệt và khả năng ghi nhớ chậm hơn so với học sinh ở các trường yên tĩnh hơn, ngay cả sau khi đã tính đến sự khác biệt về thu nhập gia đình và nguồn lực trường học.",
    practiceHelpEn:
      "This sentence reports research evidence. First identify the two groups being compared, then distinguish the measured outcomes from the conditions the researchers controlled.",
    practiceHelpVi:
      "Câu này trình bày bằng chứng nghiên cứu. Trước hết, hãy xác định hai nhóm được so sánh; sau đó phân biệt các kết quả được đo với những điều kiện mà nghiên cứu đã kiểm soát.",
    chunks: [
      { text: "This effect is not merely theoretical:", meaningVi: "Tác động này không chỉ là lý thuyết:" },
      {
        text: "several studies of schoolchildren attending schools near busy roads or airports",
        meaningVi: "một số nghiên cứu về học sinh theo học tại các trường gần đường lớn hoặc sân bay",
      },
      {
        text: "have found measurably weaker reading scores and slower memory recall compared with children at quieter schools,",
        meaningVi:
          "đã phát hiện điểm đọc hiểu thấp hơn rõ rệt và khả năng ghi nhớ chậm hơn so với học sinh ở trường yên tĩnh hơn,",
      },
      {
        text: "even after accounting for differences in family income and school resources",
        meaningVi: "ngay cả sau khi đã tính đến sự khác biệt về thu nhập gia đình và nguồn lực trường học",
      },
    ],
    grammarSkeleton:
      "Subject + verb + complement: subject (noun phrase + participle clause) + have found + object, even after + gerund phrase.",
    readingFunction:
      "This is the paragraph's key evidence sentence, grounding the abstract claim in real research.",
    readingFunctionVi: "Đây là câu bằng chứng then chốt của đoạn, đưa luận điểm trừu tượng vào nghiên cứu thực tế.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "noise-sb-p4-1",
    passageNumber: 1,
    paragraphId: "noise-p4",
    original: "However, research suggests that this adaptation is only partial.",
    simpleEnglish: "But research suggests that this adjustment is only partly true.",
    vietnamese: "Tuy nhiên, nghiên cứu cho thấy sự thích nghi này chỉ là một phần.",
    chunks: [
      { text: "However, research suggests", meaningVi: "Tuy nhiên, nghiên cứu cho thấy" },
      { text: "that this adaptation is only partial", meaningVi: "rằng sự thích nghi này chỉ là một phần" },
    ],
    grammarSkeleton: "Linking word + subject + verb + that-clause.",
    readingFunction:
      "This short sentence is the paragraph's pivot — it directly complicates the previous sentence's concession.",
    readingFunctionVi: "Câu ngắn này là bước ngoặt của đoạn — trực tiếp làm phức tạp thêm ý nhượng bộ trước đó.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "noise-sb-p4-2",
    passageNumber: 1,
    paragraphId: "noise-p4",
    original:
      "In other words, the mind may stop paying attention long before the body stops paying a price, leaving a hidden physiological cost that standard self-reported comfort surveys fail to capture.",
    simpleEnglish:
      "In simpler terms, a person may stop noticing noise long before their body stops being affected by it, creating a hidden cost that normal comfort surveys cannot detect.",
    vietnamese:
      "Nói cách khác, tâm trí có thể ngừng chú ý từ rất lâu trước khi cơ thể ngừng phải trả giá, để lại một cái giá sinh lý âm thầm mà các khảo sát tự đánh giá mức độ thoải mái thông thường không thể ghi nhận được.",
    chunks: [
      {
        text: "In other words, the mind may stop paying attention",
        meaningVi: "Nói cách khác, tâm trí có thể ngừng chú ý",
      },
      {
        text: "long before the body stops paying a price,",
        meaningVi: "từ rất lâu trước khi cơ thể ngừng phải trả giá,",
      },
      { text: "leaving a hidden physiological cost", meaningVi: "để lại một cái giá sinh lý âm thầm" },
      {
        text: "that standard self-reported comfort surveys fail to capture",
        meaningVi: "mà các khảo sát tự đánh giá mức độ thoải mái thông thường không thể ghi nhận được",
      },
    ],
    grammarSkeleton:
      "Linking phrase + subject + modal + verb, long before + clause, present participle clause + relative clause.",
    readingFunction:
      "This closing sentence sums up the paragraph's central insight in a memorable, quotable way.",
    readingFunctionVi: "Câu kết này tóm gọn ý chính của đoạn theo cách dễ nhớ, dễ trích dẫn.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "noise-sb-p5-1",
    passageNumber: 1,
    paragraphId: "noise-p5",
    original:
      "Proposed measures include planting green buffer zones of trees and shrubs along busy roads, restricting construction work to fixed hours, and requiring better sound insulation in new residential buildings.",
    simpleEnglish:
      "Suggested solutions include planting green buffer zones of trees and bushes along busy roads, limiting construction work to set hours, and requiring better sound insulation in new homes.",
    vietnamese:
      "Các biện pháp được đề xuất bao gồm trồng vùng đệm cây xanh và bụi rậm dọc theo các con đường đông đúc, giới hạn công việc xây dựng trong khung giờ cố định, và yêu cầu cách âm tốt hơn cho các tòa nhà dân cư mới.",
    chunks: [
      {
        text: "Proposed measures include planting green buffer zones of trees and shrubs along busy roads,",
        meaningVi: "Các biện pháp được đề xuất bao gồm trồng vùng đệm cây xanh và bụi rậm dọc các con đường đông đúc,",
      },
      {
        text: "restricting construction work to fixed hours,",
        meaningVi: "giới hạn công việc xây dựng trong khung giờ cố định,",
      },
      {
        text: "and requiring better sound insulation in new residential buildings",
        meaningVi: "và yêu cầu cách âm tốt hơn cho các tòa nhà dân cư mới",
      },
    ],
    grammarSkeleton:
      "Subject + verb + object (three parallel gerund phrases joined by commas and 'and').",
    readingFunction:
      "This sentence lists the passage's concrete proposed solutions, directly tested by the multiple-choice question about solutions.",
    readingFunctionVi: "Câu này liệt kê các giải pháp cụ thể mà bài đọc đề xuất, được kiểm tra trực tiếp qua câu hỏi trắc nghiệm về giải pháp.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
];
