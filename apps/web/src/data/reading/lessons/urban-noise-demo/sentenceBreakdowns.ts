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
    id: "noise-sb-p1-3",
    passageNumber: 1,
    paragraphId: "noise-p1",
    original:
      "For many residents, this urban noise is treated as little more than a mild nuisance, something to tolerate rather than a serious problem.",
    simpleEnglish:
      "For many people living in cities, this noise is seen as only a minor annoyance — something to put up with, not a real problem.",
    vietnamese:
      "Đối với nhiều cư dân, tiếng ồn đô thị này chỉ được xem là một sự phiền toái nhỏ, một điều cần chịu đựng chứ không phải một vấn đề nghiêm trọng.",
    chunks: [
      { text: "For many residents,", meaningVi: "Đối với nhiều cư dân," },
      {
        text: "this urban noise is treated as little more than a mild nuisance,",
        meaningVi: "tiếng ồn đô thị này chỉ được xem là một sự phiền toái nhỏ,",
      },
      {
        text: "something to tolerate rather than a serious problem.",
        meaningVi: "một điều cần chịu đựng chứ không phải một vấn đề nghiêm trọng.",
      },
    ],
    grammarSkeleton:
      "Prepositional phrase + subject + passive verb (is treated as) + noun phrase, appositive noun phrase (something to...).",
    readingFunction:
      "States the dismissive attitude the passage is about to challenge.",
    readingFunctionVi:
      "Câu này nêu thái độ xem nhẹ mà bài đọc sắp phản bác.",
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
    id: "noise-sb-p1-4",
    passageNumber: 1,
    paragraphId: "noise-p1",
    original:
      "The effects, they suggest, reach well beyond simple irritation.",
    simpleEnglish:
      "These effects, researchers say, go far beyond just feeling annoyed.",
    vietnamese:
      "Họ cho rằng những tác động này vượt xa cảm giác khó chịu đơn thuần.",
    chunks: [
      { text: "The effects, they suggest,", meaningVi: "Họ cho rằng những tác động này," },
      { text: "reach well beyond simple irritation.", meaningVi: "vượt xa cảm giác khó chịu đơn thuần." },
    ],
    grammarSkeleton:
      "Subject + inserted reporting clause (they suggest) + verb + prepositional phrase.",
    readingFunction:
      "Closing sentence that promises effects beyond mere annoyance, setting up the rest of the passage.",
    readingFunctionVi:
      "Câu kết đoạn này hứa hẹn các tác động vượt xa sự khó chịu đơn thuần, mở đường cho phần còn lại của bài đọc.",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "noise-sb-p2-3",
    passageNumber: 1,
    paragraphId: "noise-p2",
    original:
      "When the body is exposed to noise, it responds much as it would to any other source of stress.",
    simpleEnglish:
      "When the body encounters noise, it reacts in a similar way to how it would react to any other kind of stress.",
    vietnamese:
      "Khi cơ thể tiếp xúc với tiếng ồn, nó phản ứng gần giống như khi tiếp xúc với bất kỳ nguồn căng thẳng nào khác.",
    chunks: [
      { text: "When the body is exposed to noise,", meaningVi: "Khi cơ thể tiếp xúc với tiếng ồn," },
      { text: "it responds much as it would", meaningVi: "nó phản ứng gần giống như" },
      { text: "to any other source of stress.", meaningVi: "với bất kỳ nguồn căng thẳng nào khác." },
    ],
    grammarSkeleton:
      "When-clause + main clause with comparison (as it would to...).",
    readingFunction:
      "Introduces the paragraph's core comparison — noise as a stressor like any other.",
    readingFunctionVi:
      "Câu mở đầu này giới thiệu phép so sánh cốt lõi của đoạn: tiếng ồn như một tác nhân gây căng thẳng.",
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
    id: "noise-sb-p2-4",
    passageNumber: 1,
    paragraphId: "noise-p2",
    original:
      "A brief, one-off sound causes only a temporary reaction, but chronic exposure to traffic or construction noise keeps this stress response switched on for far longer than the body was designed to manage.",
    simpleEnglish:
      "A short, one-time sound only causes a brief reaction, but ongoing exposure to traffic or construction noise leaves this stress response active for much longer than the body was built to handle.",
    vietnamese:
      "Một âm thanh ngắn, chỉ xảy ra một lần, chỉ gây ra phản ứng tạm thời, nhưng việc phơi nhiễm kéo dài với tiếng ồn giao thông hoặc xây dựng khiến phản ứng căng thẳng này duy trì lâu hơn nhiều so với khả năng cơ thể được thiết kế để xử lý.",
    chunks: [
      {
        text: "A brief, one-off sound causes only a temporary reaction,",
        meaningVi: "Một âm thanh ngắn, chỉ xảy ra một lần, chỉ gây ra phản ứng tạm thời,",
      },
      {
        text: "but chronic exposure to traffic or construction noise",
        meaningVi: "nhưng việc phơi nhiễm kéo dài với tiếng ồn giao thông hoặc xây dựng",
      },
      {
        text: "keeps this stress response switched on",
        meaningVi: "khiến phản ứng căng thẳng này tiếp tục duy trì",
      },
      {
        text: "for far longer than the body was designed to manage.",
        meaningVi: "lâu hơn nhiều so với khả năng cơ thể được thiết kế để xử lý.",
      },
    ],
    grammarSkeleton:
      "Subject + verb + object, contrast clause (but + subject + verb + comparative phrase).",
    readingFunction:
      "Contrasts brief vs. chronic exposure, setting up the paragraph's focus on long-term effects.",
    readingFunctionVi:
      "Câu này đối chiếu phơi nhiễm ngắn hạn với dài hạn, mở đường cho trọng tâm của đoạn về tác động lâu dài.",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "noise-sb-p2-5",
    passageNumber: 1,
    paragraphId: "noise-p2",
    original:
      "Over months and years, researchers have linked this prolonged strain to a higher risk of cardiovascular problems, including high blood pressure and heart disease.",
    simpleEnglish:
      "Over months and years, researchers have connected this long-lasting strain to a greater risk of heart and blood vessel problems, including high blood pressure and heart disease.",
    vietnamese:
      "Trong nhiều tháng và nhiều năm, các nhà nghiên cứu đã liên kết tình trạng căng thẳng kéo dài này với nguy cơ cao hơn về các vấn đề tim mạch, bao gồm huyết áp cao và bệnh tim.",
    practiceHelpEn:
      "This sentence follows the pattern 'have linked X to Y'. The opening time phrase sets the timeframe, and 'including' introduces two concrete examples of Y.",
    practiceHelpVi:
      "Câu này theo cấu trúc 'have linked X to Y'. Cụm thời gian ở đầu câu nêu khung thời gian, và 'including' giới thiệu hai ví dụ cụ thể của Y.",
    chunks: [
      { text: "Over months and years,", meaningVi: "Trong nhiều tháng và nhiều năm," },
      {
        text: "researchers have linked this prolonged strain",
        meaningVi: "các nhà nghiên cứu đã liên kết tình trạng căng thẳng kéo dài này",
      },
      {
        text: "to a higher risk of cardiovascular problems,",
        meaningVi: "với nguy cơ cao hơn về các vấn đề tim mạch,",
      },
      {
        text: "including high blood pressure and heart disease.",
        meaningVi: "bao gồm huyết áp cao và bệnh tim.",
      },
    ],
    grammarSkeleton:
      "Time phrase + subject + present-perfect verb (have linked) + object + to-phrase, including + noun list.",
    readingFunction:
      "Provides the paragraph's key research evidence, linking months of prolonged physiological strain to serious long-term health consequences.",
    readingFunctionVi:
      "Đây là câu bằng chứng nghiên cứu then chốt của đoạn, liên kết tình trạng căng thẳng sinh lý kéo dài nhiều tháng với những hậu quả sức khỏe nghiêm trọng lâu dài.",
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
    id: "noise-sb-p3-3",
    passageNumber: 1,
    paragraphId: "noise-p3",
    original:
      "Beyond its physical toll, noise also competes for mental resources that would otherwise go toward thinking and concentration.",
    simpleEnglish:
      "Beyond harming the body, noise also competes for mental energy that would otherwise be used for thinking and focusing.",
    vietnamese:
      "Ngoài tác động thể chất, tiếng ồn còn cạnh tranh nguồn lực tinh thần vốn dùng cho việc suy nghĩ và tập trung.",
    chunks: [
      { text: "Beyond its physical toll,", meaningVi: "Ngoài tác động thể chất," },
      { text: "noise also competes for mental resources", meaningVi: "tiếng ồn còn cạnh tranh nguồn lực tinh thần" },
      {
        text: "that would otherwise go toward thinking and concentration.",
        meaningVi: "vốn dùng cho việc suy nghĩ và tập trung.",
      },
    ],
    grammarSkeleton:
      "Prepositional phrase (Beyond + noun) + subject + verb + object, relative clause.",
    readingFunction:
      "Transition sentence shifting the paragraph's focus from physical to mental effects.",
    readingFunctionVi:
      "Câu chuyển tiếp này đưa trọng tâm của đoạn từ tác động thể chất sang tác động tinh thần.",
    isEvidenceSentence: true,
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
    id: "noise-sb-p3-4",
    passageNumber: 1,
    paragraphId: "noise-p3",
    original:
      "For adults, chronically noisy workplaces have similarly been associated with more errors on tasks that demand sustained concentration, suggesting that the cognitive costs of noise persist well into later life.",
    simpleEnglish:
      "For adults, workplaces that are constantly noisy have also been linked to more mistakes on tasks requiring sustained focus, suggesting that noise's effects on thinking continue well into adulthood.",
    vietnamese:
      "Đối với người lớn, những nơi làm việc ồn ào kéo dài cũng được cho là liên quan đến nhiều lỗi hơn trong các nhiệm vụ đòi hỏi sự tập trung liên tục, cho thấy cái giá về nhận thức của tiếng ồn vẫn tiếp diễn đến tuổi trưởng thành.",
    chunks: [
      {
        text: "For adults, chronically noisy workplaces",
        meaningVi: "Đối với người lớn, những nơi làm việc ồn ào kéo dài",
      },
      {
        text: "have similarly been associated with more errors",
        meaningVi: "cũng được cho là liên quan đến nhiều lỗi hơn",
      },
      {
        text: "on tasks that demand sustained concentration,",
        meaningVi: "trong các nhiệm vụ đòi hỏi sự tập trung liên tục,",
      },
      {
        text: "suggesting that the cognitive costs of noise persist well into later life.",
        meaningVi: "cho thấy cái giá về nhận thức của tiếng ồn vẫn tiếp diễn đến tuổi trưởng thành.",
      },
    ],
    grammarSkeleton:
      "Prepositional phrase + subject + passive verb (have been associated with) + object, relative clause, present-participle clause.",
    readingFunction:
      "Extends the paragraph's evidence from children to adults, broadening the claim.",
    readingFunctionVi:
      "Câu này mở rộng bằng chứng của đoạn từ trẻ em sang người lớn, làm rộng thêm luận điểm.",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "noise-sb-p4-3",
    passageNumber: 1,
    paragraphId: "noise-p4",
    original:
      "Many city dwellers insist that they have simply become used to the noise around them, no longer noticing traffic or construction once they have lived with it for long enough.",
    simpleEnglish:
      "Many people who live in cities claim that they have simply gotten used to the noise around them, no longer noticing traffic or construction once they've lived with it long enough.",
    vietnamese:
      "Nhiều cư dân thành phố khẳng định rằng họ đơn giản là đã quen với tiếng ồn xung quanh, không còn để ý đến giao thông hay xây dựng sau khi đã sống chung với nó đủ lâu.",
    chunks: [
      { text: "Many city dwellers insist", meaningVi: "Nhiều cư dân thành phố khẳng định" },
      {
        text: "that they have simply become used to the noise around them,",
        meaningVi: "rằng họ đơn giản là đã quen với tiếng ồn xung quanh,",
      },
      {
        text: "no longer noticing traffic or construction",
        meaningVi: "không còn để ý đến giao thông hay xây dựng",
      },
      {
        text: "once they have lived with it for long enough.",
        meaningVi: "sau khi đã sống chung với nó đủ lâu.",
      },
    ],
    grammarSkeleton:
      "Subject + verb + that-clause, present-participle clause, once-clause.",
    readingFunction:
      "Introduces the common belief the paragraph will go on to complicate.",
    readingFunctionVi:
      "Câu mở đầu này giới thiệu quan niệm phổ biến mà đoạn văn sẽ làm phức tạp thêm.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "noise-sb-p4-4",
    passageNumber: 1,
    paragraphId: "noise-p4",
    original:
      "This process, known as habituation, is real: conscious awareness of background noise does fade with repeated exposure.",
    simpleEnglish:
      "This process, called habituation, is genuine: people's conscious awareness of background noise really does fade the more they are exposed to it.",
    vietnamese:
      "Quá trình này, được gọi là sự quen dần, là có thật: nhận thức có ý thức về tiếng ồn nền thực sự mờ dần theo sự tiếp xúc lặp lại.",
    chunks: [
      {
        text: "This process, known as habituation, is real:",
        meaningVi: "Quá trình này, được gọi là sự quen dần, là có thật:",
      },
      { text: "conscious awareness of background noise", meaningVi: "nhận thức có ý thức về tiếng ồn nền" },
      { text: "does fade with repeated exposure.", meaningVi: "thực sự mờ dần theo sự tiếp xúc lặp lại." },
    ],
    grammarSkeleton:
      "Subject + appositive (known as...) + verb + complement: subject + emphatic verb (does fade).",
    readingFunction:
      "Defines 'habituation' and concedes it is genuine, before the paragraph challenges it.",
    readingFunctionVi:
      "Câu này định nghĩa 'sự quen dần' (habituation) và thừa nhận nó có thật, trước khi đoạn văn phản biện.",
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
    id: "noise-sb-p4-5",
    passageNumber: 1,
    paragraphId: "noise-p4",
    original:
      "Even when people report feeling unaffected, measurements of their heart rate, blood pressure, and stress hormones often show that the body continues to react to noise much as it did before habituation set in.",
    simpleEnglish:
      "Even when people say they don't feel affected anymore, measurements of their heart rate, blood pressure, and stress hormones often show that the body is still reacting to the noise almost as strongly as before they got used to it.",
    vietnamese:
      "Ngay cả khi mọi người cho biết họ không còn cảm thấy bị ảnh hưởng, các phép đo nhịp tim, huyết áp và hormone căng thẳng của họ thường cho thấy cơ thể vẫn tiếp tục phản ứng với tiếng ồn gần như trước khi quá trình quen dần bắt đầu.",
    chunks: [
      {
        text: "Even when people report feeling unaffected,",
        meaningVi: "Ngay cả khi mọi người cho biết họ không còn cảm thấy bị ảnh hưởng,",
      },
      {
        text: "measurements of their heart rate, blood pressure, and stress hormones",
        meaningVi: "các phép đo nhịp tim, huyết áp và hormone căng thẳng của họ",
      },
      {
        text: "often show that the body continues to react to noise",
        meaningVi: "thường cho thấy cơ thể vẫn tiếp tục phản ứng với tiếng ồn",
      },
      {
        text: "much as it did before habituation set in.",
        meaningVi: "gần như trước khi quá trình quen dần bắt đầu.",
      },
    ],
    grammarSkeleton:
      "Even-when clause, subject (noun-phrase list) + verb + that-clause, comparative clause.",
    readingFunction:
      "The paragraph's key evidence sentence — the gap between felt and measured effects.",
    readingFunctionVi:
      "Đây là câu bằng chứng then chốt của đoạn — khoảng cách giữa cảm nhận và tác động đo lường được.",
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
    id: "noise-sb-p5-2",
    passageNumber: 1,
    paragraphId: "noise-p5",
    original:
      "Given this evidence, a growing number of urban planners and public health bodies now argue that noise should be regulated with the same seriousness as air pollution, rather than dismissed as an unavoidable feature of city life.",
    simpleEnglish:
      "Given this evidence, more and more urban planners and public health organisations now argue that noise should be controlled just as strictly as air pollution, instead of being dismissed as an unavoidable part of city life.",
    vietnamese:
      "Trước những bằng chứng này, ngày càng nhiều nhà quy hoạch đô thị và tổ chức y tế công cộng hiện lập luận rằng tiếng ồn nên được quản lý nghiêm túc như ô nhiễm không khí, thay vì bị xem là một đặc điểm không thể tránh khỏi của đời sống thành phố.",
    chunks: [
      { text: "Given this evidence,", meaningVi: "Trước những bằng chứng này," },
      {
        text: "a growing number of urban planners and public health bodies now argue",
        meaningVi: "ngày càng nhiều nhà quy hoạch đô thị và tổ chức y tế công cộng hiện lập luận",
      },
      {
        text: "that noise should be regulated with the same seriousness as air pollution,",
        meaningVi: "rằng tiếng ồn nên được quản lý nghiêm túc như ô nhiễm không khí,",
      },
      {
        text: "rather than dismissed as an unavoidable feature of city life.",
        meaningVi: "thay vì bị xem là một đặc điểm không thể tránh khỏi của đời sống thành phố.",
      },
    ],
    grammarSkeleton:
      "Participle phrase (Given...) + subject + verb + that-clause, rather than + past-participle phrase.",
    readingFunction:
      "States the passage's final policy claim, supported by the rest of the paragraph.",
    readingFunctionVi:
      "Câu này nêu luận điểm chính sách cuối cùng của bài đọc, được phần còn lại của đoạn hỗ trợ.",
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
  {
    id: "noise-sb-p5-3",
    passageNumber: 1,
    paragraphId: "noise-p5",
    original:
      "Whether such measures are widely adopted may depend on how successfully researchers can convince city governments that urban noise is not simply an inconvenience, but a genuine and measurable threat to long-term public health.",
    simpleEnglish:
      "Whether these measures are widely adopted may depend on how well researchers can persuade city governments that urban noise is not just an inconvenience, but a real and measurable threat to long-term public health.",
    vietnamese:
      "Liệu các biện pháp này có được áp dụng rộng rãi hay không có thể phụ thuộc vào việc các nhà nghiên cứu thuyết phục chính quyền thành phố thành công đến đâu rằng tiếng ồn đô thị không chỉ là một sự bất tiện, mà là một mối đe dọa thực sự và có thể đo lường được đối với sức khỏe cộng đồng lâu dài.",
    chunks: [
      {
        text: "Whether such measures are widely adopted",
        meaningVi: "Liệu các biện pháp này có được áp dụng rộng rãi hay không",
      },
      {
        text: "may depend on how successfully researchers can convince city governments",
        meaningVi: "có thể phụ thuộc vào việc các nhà nghiên cứu thuyết phục chính quyền thành phố thành công đến đâu",
      },
      {
        text: "that urban noise is not simply an inconvenience,",
        meaningVi: "rằng tiếng ồn đô thị không chỉ là một sự bất tiện,",
      },
      {
        text: "but a genuine and measurable threat to long-term public health.",
        meaningVi: "mà là một mối đe dọa thực sự và có thể đo lường được đối với sức khỏe cộng đồng lâu dài.",
      },
    ],
    grammarSkeleton:
      "Whether-clause (subject) + modal + depend on + how-clause, that-clause (not X, but Y).",
    readingFunction:
      "Closes the passage on an open question about future policy action.",
    readingFunctionVi:
      "Câu này khép lại bài đọc bằng một câu hỏi mở về hành động chính sách trong tương lai.",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
];
