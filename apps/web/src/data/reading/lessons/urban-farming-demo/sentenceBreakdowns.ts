import type { SentenceBreakdownV2 } from "../../../../types/readingStudy.types";

// Coverage note: not exhaustive (the passage has 32 sentences total). Every
// sentence used as a question's evidenceText is broken down here (so
// Sentence Help / evidence integrity never points at an unbroken-down
// sentence), plus each paragraph's opening/topic sentence, giving every
// paragraph at least one entry. 21 of 32 sentences.
export const urbanFarmingSentenceBreakdowns: SentenceBreakdownV2[] = [
  // --- Paragraph 1 ---
  {
    id: "urban-sb-p1-1",
    passageNumber: 1,
    paragraphId: "urban-p1",
    original: "In recent years, growing food inside cities has become increasingly common.",
    simpleEnglish: "In the last few years, more and more people have started growing food in cities.",
    vietnamese: "Trong những năm gần đây, việc trồng thực phẩm trong thành phố đã trở nên ngày càng phổ biến.",
    chunks: [
      { text: "In recent years,", meaningVi: "Trong những năm gần đây," },
      { text: "growing food inside cities", meaningVi: "việc trồng thực phẩm trong thành phố" },
      { text: "has become increasingly common", meaningVi: "đã trở nên ngày càng phổ biến" },
    ],
    grammarSkeleton: "Time phrase + gerund subject + has become + adverb + adjective.",
    readingFunction: "This opening sentence introduces the topic and signals a rising trend.",
    readingFunctionVi: "Câu mở đầu giới thiệu chủ đề và báo hiệu một xu hướng đang gia tăng.",
    isEvidenceSentence: false,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "urban-sb-p1-3",
    passageNumber: 1,
    paragraphId: "urban-p1",
    original:
      "This practice, generally known as urban farming, ranges from small household containers to large commercial operations that supply local shops and restaurants.",
    simpleEnglish:
      "This activity, usually called urban farming, includes anything from small containers at home to large businesses that sell to local shops and restaurants.",
    vietnamese:
      "Hoạt động này, thường được gọi là urban farming, trải dài từ những chậu trồng nhỏ tại nhà đến các mô hình kinh doanh lớn cung cấp cho cửa hàng và nhà hàng địa phương.",
    chunks: [
      { text: "This practice,", meaningVi: "Hoạt động này," },
      { text: "generally known as urban farming,", meaningVi: "thường được gọi là urban farming," },
      { text: "ranges from small household containers", meaningVi: "trải dài từ những chậu trồng nhỏ tại nhà" },
      {
        text: "to large commercial operations that supply local shops and restaurants",
        meaningVi: "đến các mô hình kinh doanh lớn cung cấp cho cửa hàng và nhà hàng địa phương",
      },
    ],
    grammarSkeleton: "Subject + appositive (naming the practice) + ranges from X to Y + relative clause.",
    readingFunction:
      "This sentence names the practice and defines its scale, from the smallest to the largest examples the passage will discuss.",
    readingFunctionVi:
      "Câu này gọi tên thực hành và xác định quy mô của nó, từ ví dụ nhỏ nhất đến lớn nhất mà bài đọc sẽ đề cập.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },

  // --- Paragraph 2 ---
  {
    id: "urban-sb-p2-1",
    passageNumber: 1,
    paragraphId: "urban-p2",
    original: "The simplest form of urban farming uses space that already exists.",
    simpleEnglish: "The easiest kind of urban farming uses space that is already there.",
    vietnamese: "Hình thức đơn giản nhất của urban farming sử dụng không gian đã có sẵn.",
    chunks: [
      { text: "The simplest form of urban farming", meaningVi: "Hình thức đơn giản nhất của urban farming" },
      { text: "uses space that already exists", meaningVi: "sử dụng không gian đã có sẵn" },
    ],
    grammarSkeleton: "Subject + verb + object + relative clause.",
    readingFunction: "This topic sentence sets up the low-tech methods the rest of the paragraph lists.",
    readingFunctionVi: "Câu chủ đề này mở đầu cho các phương pháp ít công nghệ mà phần còn lại của đoạn liệt kê.",
    isEvidenceSentence: false,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "urban-sb-p2-3",
    passageNumber: 1,
    paragraphId: "urban-p2",
    original:
      "Rooftop farms take this a step further: soil or growing trays are placed directly on top of a building, sometimes covering several thousand square metres.",
    simpleEnglish:
      "Rooftop farms go even further: soil or growing trays are put right on top of a building, sometimes covering a very large area.",
    vietnamese:
      "Trang trại trên mái nhà tiến xa hơn: đất hoặc khay trồng được đặt trực tiếp trên nóc tòa nhà, đôi khi phủ diện tích tới hàng nghìn mét vuông.",
    practiceHelpEn:
      "This sentence has two parts joined by a colon: a general claim, then the specific method and its possible scale. Notice how the size is expressed as a number plus a unit.",
    practiceHelpVi:
      "Câu này có hai phần nối bằng dấu hai chấm: một nhận định chung, sau đó là phương pháp cụ thể và quy mô có thể đạt được. Hãy chú ý cách diện tích được diễn đạt bằng một con số cộng với đơn vị đo.",
    chunks: [
      { text: "Rooftop farms take this a step further:", meaningVi: "Trang trại trên mái nhà tiến xa hơn:" },
      {
        text: "soil or growing trays are placed directly on top of a building,",
        meaningVi: "đất hoặc khay trồng được đặt trực tiếp trên nóc tòa nhà,",
      },
      {
        text: "sometimes covering several thousand square metres",
        meaningVi: "đôi khi phủ diện tích tới hàng nghìn mét vuông",
      },
    ],
    grammarSkeleton: "Subject + verb phrase + colon + passive clause + present participle clause (result/extent).",
    readingFunction:
      "This sentence gives the most concrete, largest-scale example of a low-tech method, closing the paragraph's list.",
    readingFunctionVi:
      "Câu này đưa ra ví dụ cụ thể, quy mô lớn nhất của một phương pháp ít công nghệ, khép lại danh sách của đoạn.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },

  // --- Paragraph 3 ---
  {
    id: "urban-sb-p3-1",
    passageNumber: 1,
    paragraphId: "urban-p3",
    original:
      "A newer and more technical approach is vertical farming, in which crops are grown in stacked layers inside a building rather than outdoors.",
    simpleEnglish:
      "A newer, more technical method is vertical farming, where crops are grown in layers stacked on top of each other inside a building instead of outside.",
    vietnamese:
      "Một phương pháp mới hơn và mang tính kỹ thuật cao hơn là vertical farming, trong đó cây trồng được trồng thành các lớp xếp chồng lên nhau trong nhà thay vì ngoài trời.",
    chunks: [
      { text: "A newer and more technical approach", meaningVi: "Một phương pháp mới hơn, kỹ thuật hơn" },
      { text: "is vertical farming,", meaningVi: "là vertical farming," },
      {
        text: "in which crops are grown in stacked layers inside a building rather than outdoors",
        meaningVi: "trong đó cây trồng được trồng thành các lớp xếp chồng trong nhà thay vì ngoài trời",
      },
    ],
    grammarSkeleton: "Subject + linking verb + noun (naming) + relative clause (in which...).",
    readingFunction: "This topic sentence names and defines the paragraph's main subject: vertical farming.",
    readingFunctionVi: "Câu chủ đề này gọi tên và định nghĩa chủ đề chính của đoạn: vertical farming.",
    isEvidenceSentence: false,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "urban-sb-p3-2",
    passageNumber: 1,
    paragraphId: "urban-p3",
    original:
      "Instead of natural sunlight and soil, these farms typically rely on LED lighting and nutrient-rich water, a method known as hydroponics.",
    simpleEnglish:
      "Instead of real sunlight and soil, these farms usually depend on LED lights and water full of nutrients, a method called hydroponics.",
    vietnamese:
      "Thay vì ánh sáng mặt trời tự nhiên và đất, các trang trại này thường dựa vào đèn LED và nước giàu dinh dưỡng, một phương pháp được gọi là hydroponics.",
    practiceHelpEn:
      "This sentence contrasts two natural inputs with their technical replacements, then names the overall method at the end. Notice how the name of the method comes last, after the description.",
    practiceHelpVi:
      "Câu này đối lập hai yếu tố tự nhiên với các yếu tố thay thế mang tính kỹ thuật, rồi gọi tên phương pháp tổng thể ở cuối câu. Hãy chú ý tên phương pháp xuất hiện sau cùng, sau phần mô tả.",
    chunks: [
      { text: "Instead of natural sunlight and soil,", meaningVi: "Thay vì ánh sáng mặt trời tự nhiên và đất," },
      {
        text: "these farms typically rely on LED lighting and nutrient-rich water,",
        meaningVi: "các trang trại này thường dựa vào đèn LED và nước giàu dinh dưỡng,",
      },
      { text: "a method known as hydroponics", meaningVi: "một phương pháp được gọi là hydroponics" },
    ],
    grammarSkeleton: "Instead of + noun phrase, + subject + verb + object, + appositive (naming the method).",
    readingFunction:
      "This sentence explains the technology behind vertical farming and gives it its technical name.",
    readingFunctionVi: "Câu này giải thích công nghệ đằng sau vertical farming và đặt tên kỹ thuật cho nó.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },

  // --- Paragraph 4 ---
  {
    id: "urban-sb-p4-1",
    passageNumber: 1,
    paragraphId: "urban-p4",
    original: "Supporters of urban farming point to several clear advantages.",
    simpleEnglish: "People who support urban farming mention several clear benefits.",
    vietnamese: "Những người ủng hộ urban farming chỉ ra một số lợi ích rõ ràng.",
    chunks: [
      { text: "Supporters of urban farming", meaningVi: "Những người ủng hộ urban farming" },
      { text: "point to several clear advantages", meaningVi: "chỉ ra một số lợi ích rõ ràng" },
    ],
    grammarSkeleton: "Subject + verb phrase + object.",
    readingFunction: "This topic sentence signals that the paragraph will list benefits.",
    readingFunctionVi: "Câu chủ đề này báo hiệu đoạn văn sẽ liệt kê các lợi ích.",
    isEvidenceSentence: false,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "urban-sb-p4-3",
    passageNumber: 1,
    paragraphId: "urban-p4",
    original:
      "This shorter supply chain also lowers the amount of fuel used in transport, which supporters argue makes urban farming a more environmentally friendly source of fresh vegetables than food shipped in from distant regions.",
    simpleEnglish:
      "This shorter supply chain also reduces the fuel used for transport, which supporters say makes urban farming a more eco-friendly source of fresh vegetables than food shipped from far away.",
    vietnamese:
      "Chuỗi cung ứng ngắn hơn này cũng làm giảm lượng nhiên liệu sử dụng trong vận chuyển, điều mà người ủng hộ cho rằng khiến urban farming trở thành nguồn rau tươi thân thiện với môi trường hơn so với thực phẩm được vận chuyển từ những vùng xa xôi.",
    practiceHelpEn:
      "This long sentence has a main clause followed by a non-defining relative clause giving the supporters' interpretation. Focus on what exactly gets reduced in the main clause.",
    practiceHelpVi:
      "Câu dài này có một mệnh đề chính theo sau bởi một mệnh đề quan hệ không xác định nêu cách diễn giải của người ủng hộ. Hãy tập trung vào chính xác điều gì được giảm bớt trong mệnh đề chính.",
    chunks: [
      {
        text: "This shorter supply chain also lowers the amount of fuel used in transport,",
        meaningVi: "Chuỗi cung ứng ngắn hơn này cũng làm giảm lượng nhiên liệu sử dụng trong vận chuyển,",
      },
      {
        text: "which supporters argue makes urban farming a more environmentally friendly source of fresh vegetables",
        meaningVi: "điều mà người ủng hộ cho rằng khiến urban farming trở thành nguồn rau tươi thân thiện với môi trường hơn",
      },
      {
        text: "than food shipped in from distant regions",
        meaningVi: "so với thực phẩm được vận chuyển từ những vùng xa xôi",
      },
    ],
    grammarSkeleton: "Subject + verb + object, + non-defining relative clause (which + subject + verb + object complement) + comparison.",
    readingFunction:
      "This sentence completes the freshness argument with a second, related benefit: lower transport fuel use.",
    readingFunctionVi:
      "Câu này hoàn thiện lập luận về độ tươi bằng một lợi ích thứ hai có liên quan: giảm nhiên liệu vận chuyển.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },

  // --- Paragraph 5 ---
  {
    id: "urban-sb-p5-1",
    passageNumber: 1,
    paragraphId: "urban-p5",
    original: "Urban farms can also improve the immediate environment.",
    simpleEnglish: "Urban farms can also make the area right around them better.",
    vietnamese: "Trang trại đô thị cũng có thể cải thiện môi trường xung quanh trực tiếp.",
    chunks: [
      { text: "Urban farms can also improve", meaningVi: "Trang trại đô thị cũng có thể cải thiện" },
      { text: "the immediate environment", meaningVi: "môi trường xung quanh trực tiếp" },
    ],
    grammarSkeleton: "Subject + modal + verb + object.",
    readingFunction: "This topic sentence introduces the paragraph's environmental and social benefits.",
    readingFunctionVi: "Câu chủ đề này giới thiệu các lợi ích môi trường và xã hội của đoạn.",
    isEvidenceSentence: false,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "urban-sb-p5-3",
    passageNumber: 1,
    paragraphId: "urban-p5",
    original:
      "For residents, tending a shared plot can be a valuable source of exercise and social contact, particularly for people living in flats with little outdoor space of their own.",
    simpleEnglish:
      "For residents, looking after a shared plot can be a valuable way to get exercise and meet other people, especially for those living in flats with little outdoor space of their own.",
    vietnamese:
      "Đối với cư dân, việc chăm sóc một mảnh vườn chung có thể là một nguồn vận động và giao tiếp xã hội có giá trị, đặc biệt với những người sống trong căn hộ có ít không gian ngoài trời riêng.",
    chunks: [
      { text: "For residents,", meaningVi: "Đối với cư dân," },
      {
        text: "tending a shared plot can be a valuable source of exercise and social contact,",
        meaningVi: "việc chăm sóc một mảnh vườn chung có thể là một nguồn vận động và giao tiếp xã hội có giá trị,",
      },
      {
        text: "particularly for people living in flats with little outdoor space of their own",
        meaningVi: "đặc biệt với những người sống trong căn hộ có ít không gian ngoài trời riêng",
      },
    ],
    grammarSkeleton: "For + noun, + gerund subject + modal + linking verb + complement, + particularly for + noun phrase.",
    readingFunction:
      "This sentence narrows from environmental effects to a personal, human-scale benefit that closes the paragraph.",
    readingFunctionVi:
      "Câu này thu hẹp từ tác động môi trường sang một lợi ích mang tính cá nhân, khép lại đoạn văn.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },

  // --- Paragraph 6 ---
  {
    id: "urban-sb-p6-1",
    passageNumber: 1,
    paragraphId: "urban-p6",
    original:
      "Because they are visible and easy to visit, urban farms are also increasingly used as outdoor classrooms.",
    simpleEnglish:
      "Because they are easy to see and visit, urban farms are also being used more and more as outdoor classrooms.",
    vietnamese:
      "Vì dễ nhìn thấy và dễ tiếp cận, trang trại đô thị cũng ngày càng được sử dụng như lớp học ngoài trời.",
    chunks: [
      { text: "Because they are visible and easy to visit,", meaningVi: "Vì dễ nhìn thấy và dễ tiếp cận," },
      {
        text: "urban farms are also increasingly used as outdoor classrooms",
        meaningVi: "trang trại đô thị cũng ngày càng được sử dụng như lớp học ngoài trời",
      },
    ],
    grammarSkeleton: "Because + clause, + subject + passive verb + as + noun phrase.",
    readingFunction: "This topic sentence introduces the paragraph's educational theme and gives its reason.",
    readingFunctionVi: "Câu chủ đề này giới thiệu chủ đề giáo dục của đoạn và nêu lý do.",
    isEvidenceSentence: false,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "urban-sb-p6-2",
    passageNumber: 1,
    paragraphId: "urban-p6",
    original:
      "Schools bring pupils to nearby rooftop or community farms so that they can see, touch and sometimes taste the food they have grown themselves.",
    simpleEnglish:
      "Schools take pupils to nearby rooftop or community farms so they can see, touch, and sometimes taste the food they grew themselves.",
    vietnamese:
      "Trường học đưa học sinh đến các trang trại trên mái nhà hoặc trang trại cộng đồng gần đó để các em có thể nhìn, chạm và đôi khi nếm thử thực phẩm mà chính mình đã trồng.",
    chunks: [
      { text: "Schools bring pupils to nearby rooftop or community farms", meaningVi: "Trường học đưa học sinh đến các trang trại trên mái nhà hoặc trang trại cộng đồng gần đó" },
      {
        text: "so that they can see, touch and sometimes taste",
        meaningVi: "để các em có thể nhìn, chạm và đôi khi nếm thử",
      },
      { text: "the food they have grown themselves", meaningVi: "thực phẩm mà chính mình đã trồng" },
    ],
    grammarSkeleton: "Subject + verb + object + purpose clause (so that...) + relative clause.",
    readingFunction: "This sentence gives the concrete classroom scenario the topic sentence promised.",
    readingFunctionVi: "Câu này đưa ra tình huống lớp học cụ thể mà câu chủ đề đã hứa hẹn.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "urban-sb-p6-3",
    passageNumber: 1,
    paragraphId: "urban-p6",
    original:
      "Educators argue that this hands-on experience teaches children where food actually comes from far more effectively than a textbook diagram, and can encourage healthier eating habits later in life.",
    simpleEnglish:
      "Educators say this hands-on experience teaches children where food really comes from much better than a diagram in a textbook, and can encourage them to eat more healthily later in life.",
    vietnamese:
      "Các nhà giáo dục cho rằng trải nghiệm thực tế này dạy trẻ em về nguồn gốc thực sự của thực phẩm hiệu quả hơn nhiều so với một sơ đồ trong sách giáo khoa, và có thể khuyến khích thói quen ăn uống lành mạnh hơn về sau.",
    practiceHelpEn:
      "This sentence has two effects joined by 'and': one about understanding, one about future behaviour. Focus on the second effect — what kind of habits it may encourage.",
    practiceHelpVi:
      "Câu này có hai tác động được nối bằng 'and': một về sự hiểu biết, một về hành vi trong tương lai. Hãy tập trung vào tác động thứ hai — loại thói quen nào có thể được khuyến khích.",
    chunks: [
      { text: "Educators argue that this hands-on experience", meaningVi: "Các nhà giáo dục cho rằng trải nghiệm thực tế này" },
      {
        text: "teaches children where food actually comes from far more effectively than a textbook diagram,",
        meaningVi: "dạy trẻ em về nguồn gốc thực sự của thực phẩm hiệu quả hơn nhiều so với một sơ đồ trong sách giáo khoa,",
      },
      {
        text: "and can encourage healthier eating habits later in life",
        meaningVi: "và có thể khuyến khích thói quen ăn uống lành mạnh hơn về sau",
      },
    ],
    grammarSkeleton: "Subject + verb + that-clause (object + comparison) + and + modal + verb + object.",
    readingFunction:
      "This closing sentence gives the expert justification for the educational value described in the paragraph.",
    readingFunctionVi: "Câu kết này đưa ra lý giải của chuyên gia cho giá trị giáo dục được mô tả trong đoạn.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },

  // --- Paragraph 7 ---
  {
    id: "urban-sb-p7-1",
    passageNumber: 1,
    paragraphId: "urban-p7",
    original: "Despite these benefits, urban farming faces real practical limits.",
    simpleEnglish: "Even with these benefits, urban farming has real practical problems.",
    vietnamese: "Dù có những lợi ích này, urban farming vẫn gặp phải những giới hạn thực tế.",
    chunks: [
      { text: "Despite these benefits,", meaningVi: "Dù có những lợi ích này," },
      { text: "urban farming faces real practical limits", meaningVi: "urban farming vẫn gặp phải những giới hạn thực tế" },
    ],
    grammarSkeleton: "Despite + noun phrase, + subject + verb + object.",
    readingFunction: "This sentence pivots the passage from benefits to limitations.",
    readingFunctionVi: "Câu này chuyển bài đọc từ lợi ích sang giới hạn.",
    isEvidenceSentence: false,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "urban-sb-p7-3",
    passageNumber: 1,
    paragraphId: "urban-p7",
    original:
      "High property prices also make it difficult to set aside land for growing food rather than for housing or offices.",
    simpleEnglish:
      "High property prices also make it hard to set land aside for growing food instead of for housing or offices.",
    vietnamese:
      "Giá bất động sản cao cũng khiến việc dành riêng đất để trồng thực phẩm thay vì xây nhà ở hoặc văn phòng trở nên khó khăn.",
    practiceHelpEn:
      "This sentence names one constraint (property prices) and shows the choice it creates for how land gets used, contrasted with two alternative uses named at the end. Notice the 'rather than' contrast.",
    practiceHelpVi:
      "Câu này nêu một giới hạn (giá bất động sản) và cho thấy sự lựa chọn mà nó tạo ra trong cách sử dụng đất, được đối lập với hai cách sử dụng khác nêu ở cuối câu. Hãy chú ý cấu trúc tương phản 'rather than'.",
    chunks: [
      { text: "High property prices also make it difficult", meaningVi: "Giá bất động sản cao cũng khiến việc này trở nên khó khăn" },
      { text: "to set aside land for growing food", meaningVi: "để dành riêng đất cho việc trồng thực phẩm" },
      { text: "rather than for housing or offices", meaningVi: "thay vì cho nhà ở hoặc văn phòng" },
    ],
    grammarSkeleton: "Subject + make it + adjective + to-infinitive clause + rather than + noun phrase.",
    readingFunction: "This sentence adds a third, economic constraint to the two already given.",
    readingFunctionVi: "Câu này bổ sung giới hạn thứ ba, mang tính kinh tế, vào hai giới hạn đã nêu.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "urban-sb-p7-4",
    passageNumber: 1,
    paragraphId: "urban-p7",
    original:
      "For these reasons, most experts agree that urban farming cannot realistically replace conventional agriculture on a large scale, which still supplies the vast majority of a city's food.",
    simpleEnglish:
      "For these reasons, most experts agree that urban farming cannot really replace large-scale traditional farming, which still provides most of a city's food.",
    vietnamese:
      "Vì những lý do này, hầu hết chuyên gia đồng ý rằng urban farming không thể thực sự thay thế nông nghiệp truyền thống quy mô lớn, vốn vẫn cung cấp phần lớn thực phẩm cho một thành phố.",
    chunks: [
      { text: "For these reasons, most experts agree", meaningVi: "Vì những lý do này, hầu hết chuyên gia đồng ý" },
      {
        text: "that urban farming cannot realistically replace conventional agriculture on a large scale,",
        meaningVi: "rằng urban farming không thể thực sự thay thế nông nghiệp truyền thống quy mô lớn,",
      },
      {
        text: "which still supplies the vast majority of a city's food",
        meaningVi: "vốn vẫn cung cấp phần lớn thực phẩm cho một thành phố",
      },
    ],
    grammarSkeleton: "For + noun phrase, + subject + verb + that-clause + non-defining relative clause.",
    readingFunction:
      "This closing sentence draws the paragraph's conclusion from the three limits just listed.",
    readingFunctionVi: "Câu kết này rút ra kết luận của đoạn từ ba giới hạn vừa được liệt kê.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },

  // --- Paragraph 8 ---
  {
    id: "urban-sb-p8-1",
    passageNumber: 1,
    paragraphId: "urban-p8",
    original: "The more advanced methods bring their own limitations.",
    simpleEnglish: "The more advanced methods have their own problems too.",
    vietnamese: "Các phương pháp tiên tiến hơn cũng mang theo những hạn chế riêng.",
    chunks: [
      { text: "The more advanced methods", meaningVi: "Các phương pháp tiên tiến hơn" },
      { text: "bring their own limitations", meaningVi: "mang theo những hạn chế riêng" },
    ],
    grammarSkeleton: "Subject + verb + possessive + object.",
    readingFunction: "This topic sentence narrows the previous paragraph's general limits to high-tech methods specifically.",
    readingFunctionVi: "Câu chủ đề này thu hẹp giới hạn chung của đoạn trước vào cụ thể các phương pháp công nghệ cao.",
    isEvidenceSentence: false,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "urban-sb-p8-2",
    passageNumber: 1,
    paragraphId: "urban-p8",
    original:
      "Vertical farms need a constant supply of electricity for lighting, heating and pumping water, and this energy use can be expensive, particularly where electricity prices are high.",
    simpleEnglish:
      "Vertical farms need a steady supply of electricity for lighting, heating and pumping water, and this energy use can be expensive, especially where electricity prices are high.",
    vietnamese:
      "Trang trại thẳng đứng cần nguồn điện liên tục cho việc chiếu sáng, sưởi ấm và bơm nước, và việc sử dụng năng lượng này có thể tốn kém, đặc biệt ở nơi giá điện cao.",
    practiceHelpEn:
      "This sentence lists three uses for one resource, then adds a consequence. Notice what the resource is used for, and under what condition it becomes expensive.",
    practiceHelpVi:
      "Câu này liệt kê ba mục đích sử dụng cho một nguồn tài nguyên, sau đó nêu hệ quả. Hãy chú ý nguồn tài nguyên đó được dùng để làm gì, và trong điều kiện nào thì nó trở nên tốn kém.",
    chunks: [
      {
        text: "Vertical farms need a constant supply of electricity",
        meaningVi: "Trang trại thẳng đứng cần nguồn điện liên tục",
      },
      { text: "for lighting, heating and pumping water,", meaningVi: "cho việc chiếu sáng, sưởi ấm và bơm nước," },
      {
        text: "and this energy use can be expensive, particularly where electricity prices are high",
        meaningVi: "và việc sử dụng năng lượng này có thể tốn kém, đặc biệt ở nơi giá điện cao",
      },
    ],
    grammarSkeleton: "Subject + verb + object + purpose phrase, + and + subject + modal + adjective, + particularly where + clause.",
    readingFunction: "This sentence gives the first, energy-related cost limitation of high-tech methods.",
    readingFunctionVi: "Câu này nêu hạn chế đầu tiên, liên quan đến chi phí năng lượng, của các phương pháp công nghệ cao.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "urban-sb-p8-3",
    passageNumber: 1,
    paragraphId: "urban-p8",
    original:
      "Setting up the necessary equipment also demands upfront investment, and the costs involved can put this option out of reach for many small community groups.",
    simpleEnglish:
      "Setting up the necessary equipment also requires money at the start, and these costs can put this option out of reach for many small community groups.",
    vietnamese:
      "Việc lắp đặt thiết bị cần thiết cũng đòi hỏi khoản đầu tư ban đầu, và những chi phí này có thể khiến lựa chọn này nằm ngoài khả năng của nhiều nhóm cộng đồng nhỏ.",
    practiceHelpEn:
      "This sentence names a second cost, then shows its effect on who can access this option. Focus on when this cost must be paid, relative to when the farm starts running.",
    practiceHelpVi:
      "Câu này nêu một chi phí thứ hai, sau đó cho thấy tác động của nó đến việc ai có thể tiếp cận lựa chọn này. Hãy tập trung vào thời điểm chi phí này phải được trả, so với lúc trang trại bắt đầu vận hành.",
    chunks: [
      { text: "Setting up the necessary equipment", meaningVi: "Việc lắp đặt thiết bị cần thiết" },
      { text: "also demands upfront investment,", meaningVi: "cũng đòi hỏi khoản đầu tư ban đầu," },
      {
        text: "and the costs involved can put this option out of reach for many small community groups",
        meaningVi: "và những chi phí liên quan có thể khiến lựa chọn này nằm ngoài khả năng của nhiều nhóm cộng đồng nhỏ",
      },
    ],
    grammarSkeleton: "Gerund subject + verb + object, + and + subject + modal + verb + object.",
    readingFunction: "This sentence gives the second cost limitation and its practical consequence.",
    readingFunctionVi: "Câu này nêu hạn chế chi phí thứ hai và hệ quả thực tế của nó.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },

  // --- Paragraph 9 ---
  {
    id: "urban-sb-p9-1",
    passageNumber: 1,
    paragraphId: "urban-p9",
    original: "Even so, interest in urban farming continues to grow.",
    simpleEnglish: "Even so, more and more people continue to be interested in urban farming.",
    vietnamese: "Dù vậy, sự quan tâm đến urban farming vẫn tiếp tục tăng lên.",
    chunks: [
      { text: "Even so,", meaningVi: "Dù vậy," },
      { text: "interest in urban farming continues to grow", meaningVi: "sự quan tâm đến urban farming vẫn tiếp tục tăng lên" },
    ],
    grammarSkeleton: "Linking phrase + subject + verb + to-infinitive.",
    readingFunction: "This sentence pivots from cost limitations back to a positive, forward-looking note.",
    readingFunctionVi: "Câu này chuyển từ giới hạn về chi phí trở lại một điểm tích cực, hướng về tương lai.",
    isEvidenceSentence: false,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "urban-sb-p9-2",
    passageNumber: 1,
    paragraphId: "urban-p9",
    original:
      "A number of city governments now offer grants or reduced rent to groups willing to convert unused land into productive gardens, and architects increasingly include growing space in the design of new apartment buildings.",
    simpleEnglish:
      "Several city governments now offer grants or lower rent to groups willing to turn unused land into productive gardens, and architects are including more growing space in the design of new apartment buildings.",
    vietnamese:
      "Một số chính quyền thành phố hiện cung cấp trợ cấp hoặc giảm tiền thuê cho các nhóm sẵn sàng biến đất bỏ hoang thành vườn sản xuất, và các kiến trúc sư ngày càng đưa không gian trồng trọt vào thiết kế các tòa chung cư mới.",
    practiceHelpEn:
      "This sentence lists two separate signs of support, joined by 'and': government incentives, then architectural design choices. Notice the two things a government might offer.",
    practiceHelpVi:
      "Câu này liệt kê hai dấu hiệu hỗ trợ riêng biệt, nối bằng 'and': ưu đãi từ chính quyền, và các lựa chọn thiết kế kiến trúc. Hãy chú ý hai điều mà một chính quyền có thể cung cấp.",
    chunks: [
      {
        text: "A number of city governments now offer grants or reduced rent",
        meaningVi: "Một số chính quyền thành phố hiện cung cấp trợ cấp hoặc giảm tiền thuê",
      },
      {
        text: "to groups willing to convert unused land into productive gardens,",
        meaningVi: "cho các nhóm sẵn sàng biến đất bỏ hoang thành vườn sản xuất,",
      },
      {
        text: "and architects increasingly include growing space in the design of new apartment buildings",
        meaningVi: "và các kiến trúc sư ngày càng đưa không gian trồng trọt vào thiết kế các tòa chung cư mới",
      },
    ],
    grammarSkeleton: "Subject + verb + object + to-infinitive clause, + and + subject + verb + object.",
    readingFunction: "This sentence gives two concrete pieces of evidence for the growing interest just claimed.",
    readingFunctionVi: "Câu này đưa ra hai bằng chứng cụ thể cho sự quan tâm ngày càng tăng vừa được nêu.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
];
