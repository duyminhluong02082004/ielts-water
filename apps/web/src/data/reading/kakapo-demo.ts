import type {
  QuestionLanguageHelpEntry,
  QuestionNavigatorItem,
  ReadingLesson,
} from "../../types/reading.types";
import type {
  LexiconEntry,
  PassageMapItemV2,
  ReadingStudyData,
  SentenceBreakdownV2,
} from "../../types/readingStudy.types";

const kakapoLexicon: LexiconEntry[] = [
  {
    id: "lex-critically-endangered",
    text: "critically endangered",
    normalizedText: "critically endangered",
    level: "C1",
    type: "collocation",
    ipaUK: "/ˈkrɪt.ɪ.kli ɪnˈdeɪn.dʒəd/",
    ipaUS: "/ˈkrɪt̬.ɪ.kli ɪnˈdeɪn.dʒɚd/",
    meaningVi: "cực kỳ nguy cấp",
    simpleMeaningEn: "at an extremely high risk of extinction",
    contextMeaningEn:
      "The kākāpō population is so small that the species needs intensive protection.",
    contextMeaningVi:
      "Quần thể kākāpō quá nhỏ nên loài này cần được bảo vệ tích cực.",
    collocations: [
      "critically endangered species",
      "be listed as critically endangered",
      "protect critically endangered wildlife",
      "become critically endangered",
    ],
    synonyms: [
      "gravely threatened",
      "at severe risk",
      "on the brink of extinction",
    ],
    antonyms: ["thriving", "abundant"],
    exampleBank: [
      {
        en: "The kākāpō is one of the world's most critically endangered birds.",
        vi: "Kākāpō là một trong những loài chim cực kỳ nguy cấp nhất thế giới.",
      },
      {
        en: "Conservationists are working to protect critically endangered species across New Zealand.",
        vi: "Các nhà bảo tồn đang nỗ lực bảo vệ các loài cực kỳ nguy cấp trên khắp New Zealand.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p1" }],
    source: "PASSAGE_TEXT",
    learningPriority: "essential",
    transferValue: "high",
    usageNote:
      "Always written as an adverb + adjective pair ('critically' + 'endangered'), usually placed before the noun it describes.",
    commonMistakes: [
      "Writing 'critical endangered' instead of 'critically endangered'.",
      "Confusing it with the weaker term 'endangered', which describes a lower level of risk.",
    ],
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-nocturnal",
    text: "nocturnal",
    normalizedText: "nocturnal",
    level: "B2",
    type: "adjective",
    ipaUK: "/nɒkˈtɜː.nəl/",
    ipaUS: "/nɑːkˈtɝː.nəl/",
    meaningVi: "hoạt động về đêm",
    simpleMeaningEn: "active mainly at night rather than during the day",
    contextMeaningEn:
      "The kākāpō sleeps during the day and comes out to feed and move around at night.",
    contextMeaningVi:
      "Kākāpō ngủ vào ban ngày và ra ngoài kiếm ăn, di chuyển vào ban đêm.",
    collocations: ["nocturnal animal", "nocturnal habits", "strictly nocturnal"],
    synonyms: ["night-active", "night-dwelling"],
    antonyms: ["diurnal"],
    exampleBank: [
      {
        en: "Owls are well known for being nocturnal hunters.",
        vi: "Cú là loài nổi tiếng vì săn mồi vào ban đêm.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p1" }],
    source: "PASSAGE_TEXT",
    learningPriority: "core",
    transferValue: "medium",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-flightless",
    text: "flightless",
    normalizedText: "flightless",
    level: "B1",
    type: "adjective",
    ipaUK: "/ˈflaɪt.ləs/",
    ipaUS: "/ˈflaɪt̬.ləs/",
    meaningVi: "không biết bay",
    simpleMeaningEn: "unable to fly",
    contextMeaningEn:
      "The kākāpō cannot fly and instead moves by walking and climbing.",
    contextMeaningVi:
      "Kākāpō không thể bay mà di chuyển bằng cách đi bộ và leo trèo.",
    collocations: ["flightless bird", "flightless parrot"],
    synonyms: ["unable to fly"],
    exampleBank: [
      {
        en: "The kiwi is another famous flightless bird from New Zealand.",
        vi: "Chim kiwi cũng là một loài chim không biết bay nổi tiếng của New Zealand.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p1" }],
    source: "PASSAGE_TEXT",
    learningPriority: "core",
    transferValue: "medium",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-solitary",
    text: "solitary",
    normalizedText: "solitary",
    level: "B2",
    type: "adjective",
    ipaUK: "/ˈsɒl.ɪ.tri/",
    ipaUS: "/ˈsɑː.lə.ter.i/",
    meaningVi: "đơn độc",
    simpleMeaningEn: "preferring to live or spend time alone",
    contextMeaningEn:
      "Kākāpō generally live and travel alone rather than in groups.",
    contextMeaningVi:
      "Kākāpō thường sống và di chuyển một mình thay vì theo bầy đàn.",
    collocations: ["solitary animal", "solitary lifestyle", "live a solitary life"],
    synonyms: ["reclusive", "lone"],
    antonyms: ["sociable", "gregarious"],
    exampleBank: [
      {
        en: "Many large cats, such as tigers, are solitary hunters.",
        vi: "Nhiều loài mèo lớn, như hổ, là những kẻ săn mồi đơn độc.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p2" }],
    source: "PASSAGE_TEXT",
    learningPriority: "core",
    transferValue: "medium",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-forage",
    text: "forage",
    normalizedText: "forage",
    level: "B2",
    type: "verb",
    ipaUK: "/ˈfɒr.ɪdʒ/",
    ipaUS: "/ˈfɔːr.ɪdʒ/",
    meaningVi: "kiếm ăn (trong tự nhiên)",
    simpleMeaningEn: "to search for food in the wild",
    contextMeaningEn: "Kākāpō forage on the ground for leaves, roots and seeds.",
    contextMeaningVi: "Kākāpō kiếm ăn trên mặt đất, tìm lá, rễ và hạt.",
    collocations: ["forage for food", "forage on the ground"],
    synonyms: ["scavenge", "hunt for food"],
    exampleBank: [
      {
        en: "Wild boars forage for roots and insects in the forest.",
        vi: "Lợn rừng kiếm ăn tìm rễ cây và côn trùng trong rừng.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p2" }],
    source: "PASSAGE_TEXT",
    learningPriority: "optional",
    transferValue: "medium",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-vegetarian",
    text: "vegetarian",
    normalizedText: "vegetarian",
    level: "B1",
    type: "adjective",
    ipaUK: "/ˌvedʒ.əˈteə.ri.ən/",
    ipaUS: "/ˌvedʒ.əˈter.i.ən/",
    meaningVi: "ăn chay / ăn thực vật",
    simpleMeaningEn: "eating only plants, not meat",
    contextMeaningEn:
      "The kākāpō's diet is entirely plant-based, including leaves, roots and bark.",
    contextMeaningVi:
      "Chế độ ăn của kākāpō hoàn toàn từ thực vật, gồm lá, rễ và vỏ cây.",
    collocations: ["strictly vegetarian", "vegetarian diet"],
    synonyms: ["plant-eating", "herbivorous"],
    antonyms: ["carnivorous"],
    exampleBank: [
      {
        en: "Gorillas are almost entirely vegetarian, eating mostly leaves and fruit.",
        vi: "Khỉ đột gần như ăn chay hoàn toàn, chủ yếu ăn lá và trái cây.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p2" }],
    source: "PASSAGE_TEXT",
    learningPriority: "optional",
    transferValue: "medium",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-incubation",
    text: "incubation",
    normalizedText: "incubation",
    level: "C1",
    type: "noun",
    ipaUK: "/ˌɪŋ.kjəˈbeɪ.ʃən/",
    ipaUS: "/ˌɪŋ.kjəˈbeɪ.ʃən/",
    meaningVi: "sự ấp trứng",
    simpleMeaningEn: "the process of keeping eggs warm until they hatch",
    contextMeaningEn:
      "Female kākāpō are solely responsible for incubation, keeping the eggs warm until they hatch.",
    contextMeaningVi:
      "Kākāpō cái chịu trách nhiệm duy nhất cho việc ấp trứng, giữ ấm trứng cho đến khi nở.",
    collocations: ["during incubation", "incubation period"],
    synonyms: ["egg-warming"],
    exampleBank: [
      {
        en: "Incubation of chicken eggs usually takes about 21 days.",
        vi: "Việc ấp trứng gà thường mất khoảng 21 ngày.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p3" }],
    source: "PASSAGE_TEXT",
    learningPriority: "core",
    transferValue: "medium",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-vulnerable-to-predators",
    text: "vulnerable to predators",
    normalizedText: "vulnerable to predators",
    level: "B2",
    type: "collocation",
    ipaUK: "/ˈvʌl.nər.ə.bəl tə ˈpred.ə.təz/",
    ipaUS: "/ˈvʌl.nɚ.ə.bəl tə ˈpred.ə.tɚz/",
    meaningVi: "dễ bị tổn thương trước những kẻ săn mồi",
    simpleMeaningEn: "easily harmed or attacked by predators; at risk",
    contextMeaningEn:
      "Unattended eggs and chicks are particularly vulnerable to predators.",
    contextMeaningVi:
      "Trứng và chim non không được trông coi đặc biệt dễ bị kẻ săn mồi tấn công.",
    collocations: [
      "particularly vulnerable to predators",
      "leave something vulnerable to predators",
    ],
    synonyms: ["exposed", "at risk", "defenceless"],
    antonyms: ["resilient", "protected"],
    exampleBank: [
      {
        en: "Ground-nesting birds are especially vulnerable to introduced predators.",
        vi: "Các loài chim làm tổ trên mặt đất đặc biệt dễ bị tổn thương trước những kẻ săn mồi du nhập.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p3" }],
    source: "PASSAGE_TEXT",
    learningPriority: "essential",
    transferValue: "high",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-plentiful",
    text: "plentiful",
    normalizedText: "plentiful",
    level: "B2",
    type: "adjective",
    ipaUK: "/ˈplen.tɪ.fəl/",
    ipaUS: "/ˈplen.t̬i.fəl/",
    meaningVi: "dồi dào, phong phú",
    simpleMeaningEn: "available in large amounts",
    contextMeaningEn: "Kākāpō only breed in years when food is plentiful.",
    contextMeaningVi: "Kākāpō chỉ sinh sản vào những năm thức ăn dồi dào.",
    collocations: ["plentiful food", "when food is plentiful"],
    synonyms: ["abundant", "ample"],
    antonyms: ["scarce"],
    exampleBank: [
      {
        en: "Many animals breed only when food is plentiful.",
        vi: "Nhiều loài động vật chỉ sinh sản khi thức ăn dồi dào.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p3" }],
    source: "PASSAGE_TEXT",
    learningPriority: "optional",
    transferValue: "medium",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-mammalian-predators",
    text: "mammalian predators",
    normalizedText: "mammalian predators",
    level: "C1",
    type: "noun phrase",
    meaningVi: "động vật ăn thịt có vú",
    simpleMeaningEn: "meat-eating mammals that hunt other animals",
    contextMeaningEn:
      "European settlers introduced stoats, cats and other mammalian predators that hunted kākāpō.",
    contextMeaningVi:
      "Người định cư châu Âu đã mang đến chồn ecmin, mèo và các loài động vật ăn thịt có vú khác săn kākāpō.",
    collocations: ["introduce mammalian predators", "hunted by mammalian predators"],
    synonyms: ["carnivorous mammals"],
    exampleBank: [
      {
        en: "Many island species have no natural defence against mammalian predators.",
        vi: "Nhiều loài trên đảo không có khả năng tự vệ tự nhiên trước các động vật ăn thịt có vú.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p4" }],
    source: "PASSAGE_TEXT",
    learningPriority: "core",
    transferValue: "medium",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-devastating-speed",
    text: "devastating speed",
    normalizedText: "devastating speed",
    level: "C1",
    type: "noun phrase",
    meaningVi: "tốc độ tàn khốc",
    simpleMeaningEn: "extremely quickly and with a very harmful effect",
    contextMeaningEn:
      "Introduced predators hunted kākāpō and their eggs with devastating speed.",
    contextMeaningVi:
      "Những kẻ săn mồi du nhập đã săn kākāpō và trứng của chúng với tốc độ tàn khốc.",
    collocations: ["with devastating speed", "devastating effect"],
    synonyms: ["alarming rate", "catastrophic pace"],
    exampleBank: [
      {
        en: "Deforestation is spreading across the region with devastating speed.",
        vi: "Nạn phá rừng đang lan rộng khắp khu vực với tốc độ tàn khốc.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p4" }],
    source: "PASSAGE_TEXT",
    learningPriority: "optional",
    transferValue: "high",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-collapsed",
    text: "collapsed",
    normalizedText: "collapsed",
    level: "B2",
    type: "verb",
    meaningVi: "sụp đổ, giảm mạnh",
    simpleMeaningEn: "fell suddenly and dramatically in number or amount",
    contextMeaningEn:
      "Kākāpō numbers collapsed from hundreds of thousands to just a few dozen.",
    contextMeaningVi:
      "Số lượng kākāpō đã sụp đổ từ hàng trăm nghìn xuống chỉ còn vài chục.",
    collocations: ["numbers collapsed", "population collapsed"],
    synonyms: ["plummeted", "crashed"],
    antonyms: ["recovered", "rebounded"],
    exampleBank: [
      {
        en: "Fish stocks collapsed after years of overfishing.",
        vi: "Trữ lượng cá đã sụp đổ sau nhiều năm đánh bắt quá mức.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p4" }],
    source: "PASSAGE_TEXT",
    learningPriority: "core",
    transferValue: "high",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-predator-free",
    text: "predator-free",
    normalizedText: "predator-free",
    level: "B2",
    type: "compound adjective",
    meaningVi: "không có kẻ săn mồi",
    simpleMeaningEn:
      "describes an area where harmful predator animals have been removed",
    contextMeaningEn:
      "Surviving kākāpō were relocated to predator-free offshore islands.",
    contextMeaningVi:
      "Những cá thể kākāpō còn sống sót được di dời đến các đảo ngoài khơi không có kẻ săn mồi.",
    collocations: ["predator-free island", "predator-free sanctuary"],
    synonyms: ["predator-controlled"],
    exampleBank: [
      {
        en: "New Zealand has created several predator-free islands to protect native birds.",
        vi: "New Zealand đã tạo ra một số đảo không có kẻ săn mồi để bảo vệ các loài chim bản địa.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p5" }],
    source: "PASSAGE_TEXT",
    learningPriority: "core",
    transferValue: "high",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-supplementary-feeding",
    text: "supplementary feeding",
    normalizedText: "supplementary feeding",
    level: "C1",
    type: "noun phrase",
    meaningVi: "cho ăn bổ sung",
    simpleMeaningEn: "giving animals extra food beyond what they find naturally",
    contextMeaningEn:
      "Supplementary feeding stations help raise female kākāpō's body condition before breeding.",
    contextMeaningVi:
      "Các trạm cho ăn bổ sung giúp cải thiện thể trạng của kākāpō cái trước mùa sinh sản.",
    collocations: ["supplementary feeding station", "provide supplementary feeding"],
    synonyms: ["extra feeding", "supplemental nutrition"],
    exampleBank: [
      {
        en: "Rangers use supplementary feeding to support breeding in endangered species.",
        vi: "Các kiểm lâm viên sử dụng biện pháp cho ăn bổ sung để hỗ trợ sinh sản ở các loài nguy cấp.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p5" }],
    source: "PASSAGE_TEXT",
    learningPriority: "core",
    transferValue: "medium",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-relocated",
    text: "relocated",
    normalizedText: "relocated",
    level: "B2",
    type: "verb",
    meaningVi: "di dời, tái định cư",
    simpleMeaningEn: "moved to a new place",
    contextMeaningEn:
      "Every known surviving kākāpō was relocated to predator-free islands.",
    contextMeaningVi:
      "Mọi cá thể kākāpō còn sống sót được biết đến đều được di dời đến các đảo không có kẻ săn mồi.",
    collocations: ["relocated to", "successfully relocated"],
    synonyms: ["moved", "transferred"],
    exampleBank: [
      {
        en: "The entire colony of birds was relocated to a safer habitat.",
        vi: "Toàn bộ đàn chim đã được di dời đến một môi trường sống an toàn hơn.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p5" }],
    source: "PASSAGE_TEXT",
    learningPriority: "optional",
    transferValue: "medium",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-genetic-diversity",
    text: "genetic diversity",
    normalizedText: "genetic diversity",
    level: "C1",
    type: "noun phrase",
    ipaUK: "/dʒəˌnet.ɪk daɪˈvɜː.sə.ti/",
    ipaUS: "/dʒəˌnet̬.ɪk daɪˈvɝː.sə.t̬i/",
    meaningVi: "đa dạng di truyền",
    simpleMeaningEn: "the range of different genes within a population",
    contextMeaningEn:
      "Because all kākāpō descend from so few survivors, genetic diversity is extremely limited.",
    contextMeaningVi:
      "Vì tất cả kākāpō đều có nguồn gốc từ rất ít cá thể sống sót, sự đa dạng di truyền cực kỳ hạn chế.",
    collocations: [
      "low genetic diversity",
      "limited genetic diversity",
      "increase genetic diversity",
    ],
    synonyms: ["gene pool variation"],
    antonyms: ["genetic uniformity"],
    exampleBank: [
      {
        en: "Small populations often suffer from low genetic diversity.",
        vi: "Các quần thể nhỏ thường gặp phải tình trạng đa dạng di truyền thấp.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p6" }],
    source: "PASSAGE_TEXT",
    learningPriority: "essential",
    transferValue: "high",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-fertility",
    text: "fertility",
    normalizedText: "fertility",
    level: "B2",
    type: "noun",
    meaningVi: "khả năng sinh sản",
    simpleMeaningEn: "the ability to reproduce successfully",
    contextMeaningEn: "Limited genetic diversity reduces the kākāpō's fertility.",
    contextMeaningVi:
      "Sự đa dạng di truyền hạn chế làm giảm khả năng sinh sản của kākāpō.",
    collocations: ["reduce fertility", "low fertility"],
    synonyms: ["reproductive ability"],
    antonyms: ["infertility"],
    exampleBank: [
      {
        en: "Poor nutrition can affect an animal's fertility.",
        vi: "Dinh dưỡng kém có thể ảnh hưởng đến khả năng sinh sản của động vật.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p6" }],
    source: "PASSAGE_TEXT",
    learningPriority: "core",
    transferValue: "medium",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-cautiously-optimistic",
    text: "cautiously optimistic",
    normalizedText: "cautiously optimistic",
    level: "C1",
    type: "adjective phrase",
    meaningVi: "lạc quan một cách thận trọng",
    simpleMeaningEn:
      "hopeful about the future, but aware that things could still go wrong",
    contextMeaningEn:
      "Conservationists remain cautiously optimistic about the kākāpō's future, despite ongoing risks.",
    contextMeaningVi:
      "Các nhà bảo tồn vẫn lạc quan một cách thận trọng về tương lai của kākāpō, dù vẫn còn nhiều rủi ro.",
    collocations: ["remain cautiously optimistic", "cautiously optimistic outlook"],
    synonyms: ["guardedly hopeful"],
    antonyms: ["pessimistic", "despairing"],
    exampleBank: [
      {
        en: "Doctors are cautiously optimistic about the patient's recovery.",
        vi: "Các bác sĩ lạc quan một cách thận trọng về sự hồi phục của bệnh nhân.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p6" }],
    source: "PASSAGE_TEXT",
    learningPriority: "core",
    transferValue: "high",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-predominantly",
    text: "predominantly",
    normalizedText: "predominantly",
    level: "C1",
    type: "adverb",
    ipaUK: "/prɪˈdɒm.ɪ.nənt.li/",
    ipaUS: "/prɪˈdɑː.mə.nənt.li/",
    meaningVi: "chủ yếu là",
    simpleMeaningEn: "mostly or mainly",
    contextMeaningEn:
      "The kākāpō has predominantly yellow-green feathers.",
    contextMeaningVi: "Kākāpō có bộ lông chủ yếu là màu vàng xanh.",
    collocations: ["predominantly yellow-green", "predominantly found in"],
    synonyms: ["mainly", "mostly", "largely"],
    exampleBank: [
      {
        en: "The population is predominantly made up of older birds.",
        vi: "Quần thể chủ yếu bao gồm những cá thể lớn tuổi.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p1" }],
    source: "PASSAGE_TEXT",
    learningPriority: "optional",
    transferValue: "medium",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-reported-lifespan",
    text: "reported lifespan",
    normalizedText: "reported lifespan",
    level: "C1",
    type: "noun phrase",
    ipaUK: "/rɪˈpɔː.tɪd ˈlaɪf.spæn/",
    ipaUS: "/rɪˈpɔːr.t̬ɪd ˈlaɪf.spæn/",
    meaningVi: "tuổi thọ được ghi nhận",
    simpleMeaningEn: "how long something has been recorded to live",
    contextMeaningEn:
      "The kākāpō has a reported lifespan of up to 100 years.",
    contextMeaningVi: "Kākāpō có tuổi thọ được ghi nhận lên tới 100 năm.",
    collocations: ["reported lifespan of", "long reported lifespan"],
    synonyms: ["recorded lifespan", "documented lifespan"],
    exampleBank: [
      {
        en: "The tortoise has one of the longest reported lifespans of any animal.",
        vi: "Rùa cạn có tuổi thọ được ghi nhận thuộc hàng dài nhất trong các loài động vật.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p1" }],
    source: "PASSAGE_TEXT",
    learningPriority: "optional",
    transferValue: "medium",
    // Lexicon-only: worth knowing, but paragraph 1 already highlights enough
    // words — this one stays in the full lexicon without an inline hotspot.
    isHighlighted: false,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-unique-treasures",
    text: "unique treasures",
    normalizedText: "unique treasures",
    level: "B2",
    type: "noun phrase",
    meaningVi: "báu vật độc đáo",
    simpleMeaningEn: "rare, one-of-a-kind things that deserve to be valued",
    contextMeaningEn:
      "The kākāpō is described as one of New Zealand's unique treasures.",
    contextMeaningVi:
      "Kākāpō được mô tả là một trong những báu vật độc đáo của New Zealand.",
    collocations: ["national treasures", "unique treasures of a country"],
    synonyms: ["rare gems", "national treasures"],
    exampleBank: [
      {
        en: "Ancient temples are considered unique treasures of the region.",
        vi: "Các ngôi đền cổ được coi là báu vật độc đáo của khu vực.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p1" }],
    source: "PASSAGE_TEXT",
    learningPriority: "optional",
    transferValue: "medium",
    // Lexicon-only: appears in the passage but isn't an inline hotspot —
    // part of the full lesson lexicon, not just the highlighted subset.
    isHighlighted: false,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-pale-owl-like-face",
    text: "pale owl-like face",
    normalizedText: "pale owl-like face",
    level: "B2",
    type: "noun phrase",
    meaningVi: "khuôn mặt nhạt màu giống cú",
    simpleMeaningEn: "a light-coloured face that looks like an owl's",
    contextMeaningEn:
      "The kākāpō is a large, forest-dwelling bird, with a pale owl-like face.",
    contextMeaningVi:
      "Kākāpō là một loài chim lớn sống trong rừng, có khuôn mặt nhạt màu giống cú.",
    collocations: ["owl-like face", "pale feathers"],
    synonyms: ["owlish face"],
    exampleBank: [
      {
        en: "Several owl species share a similar pale, owl-like face pattern.",
        vi: "Nhiều loài cú có kiểu khuôn mặt nhạt màu giống nhau.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p1" }],
    source: "PASSAGE_TEXT",
    learningPriority: "optional",
    transferValue: "low",
    isHighlighted: false,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-relatively-short-wings-and-tail",
    text: "relatively short wings and tail",
    normalizedText: "relatively short wings and tail",
    level: "B1",
    type: "noun phrase",
    meaningVi: "cánh và đuôi tương đối ngắn",
    simpleMeaningEn: "wings and a tail that are fairly short compared to similar birds",
    contextMeaningEn:
      "The kākāpō has predominantly yellow-green feathers and relatively short wings and tail.",
    contextMeaningVi:
      "Kākāpō có bộ lông chủ yếu màu vàng xanh cùng cánh và đuôi tương đối ngắn.",
    collocations: ["relatively short", "short wings"],
    synonyms: ["fairly short wings"],
    exampleBank: [
      {
        en: "Many flightless birds have relatively short wings compared to flying species.",
        vi: "Nhiều loài chim không biết bay có cánh tương đối ngắn so với các loài biết bay.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p1" }],
    source: "PASSAGE_TEXT",
    learningPriority: "optional",
    transferValue: "low",
    isHighlighted: false,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-long-term-survival",
    text: "long-term survival",
    normalizedText: "long-term survival",
    level: "B2",
    type: "noun phrase",
    meaningVi: "khả năng tồn tại lâu dài",
    simpleMeaningEn: "the ability to keep existing far into the future",
    contextMeaningEn:
      "The species remains critically endangered, and its long-term survival is far from guaranteed.",
    contextMeaningVi:
      "Loài này vẫn đang cực kỳ nguy cấp, và khả năng tồn tại lâu dài của nó vẫn chưa được đảm bảo.",
    collocations: ["long-term survival of", "guarantee long-term survival"],
    synonyms: ["long-term viability", "lasting survival"],
    antonyms: ["extinction"],
    exampleBank: [
      {
        en: "Habitat protection is essential for the long-term survival of many species.",
        vi: "Bảo vệ môi trường sống là điều thiết yếu cho khả năng tồn tại lâu dài của nhiều loài.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p6" }],
    source: "PASSAGE_TEXT",
    learningPriority: "core",
    transferValue: "high",
    isHighlighted: false,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-home-range",
    text: "home range",
    normalizedText: "home range",
    level: "C1",
    type: "noun phrase",
    ipaUK: "/ˈhəʊm reɪndʒ/",
    ipaUS: "/ˈhoʊm reɪndʒ/",
    meaningVi: "phạm vi sinh sống",
    simpleMeaningEn: "the area an animal normally lives and moves within",
    contextMeaningEn:
      "Kākāpō tend to occupy the same home range for many years.",
    contextMeaningVi:
      "Kākāpō thường chiếm giữ cùng một phạm vi sinh sống trong nhiều năm.",
    collocations: ["occupy a home range", "same home range"],
    synonyms: ["territory", "habitat range"],
    exampleBank: [
      {
        en: "Many predators defend their home range against rivals.",
        vi: "Nhiều loài săn mồi bảo vệ phạm vi sinh sống của mình trước các đối thủ.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p2" }],
    source: "PASSAGE_TEXT",
    learningPriority: "optional",
    transferValue: "medium",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-controlled-descent",
    text: "controlled descent",
    normalizedText: "controlled descent",
    level: "C1",
    type: "noun phrase",
    ipaUK: "/kənˌtrəʊld dɪˈsent/",
    ipaUS: "/kənˌtroʊld dɪˈsent/",
    meaningVi: "sự hạ xuống có kiểm soát",
    simpleMeaningEn: "a slow, managed movement downwards rather than a fall",
    contextMeaningEn:
      "Kākāpō flap their wings but at best manage a controlled descent to the ground.",
    contextMeaningVi:
      "Kākāpō vỗ cánh nhưng tốt nhất chỉ có thể hạ xuống mặt đất một cách có kiểm soát.",
    collocations: ["a controlled descent", "manage a controlled descent"],
    synonyms: ["gliding descent", "managed drop"],
    exampleBank: [
      {
        en: "Flying squirrels use their skin flaps to make a controlled descent between trees.",
        vi: "Sóc bay dùng màng da để hạ xuống có kiểm soát giữa các cây.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p2" }],
    source: "PASSAGE_TEXT",
    learningPriority: "optional",
    transferValue: "medium",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-forest-clearance",
    text: "forest clearance",
    normalizedText: "forest clearance",
    level: "C1",
    type: "noun phrase",
    ipaUK: "/ˈfɒr.ɪst ˈklɪə.rəns/",
    ipaUS: "/ˈfɔːr.əst ˈklɪr.əns/",
    meaningVi: "việc phát quang rừng",
    simpleMeaningEn: "the removal of forests, usually for farming or building",
    contextMeaningEn:
      "Widespread forest clearance for farming further destroyed the kākāpō's natural habitat.",
    contextMeaningVi:
      "Việc phát quang rừng trên diện rộng để làm nông nghiệp đã phá hủy thêm môi trường sống tự nhiên của kākāpō.",
    collocations: ["widespread forest clearance", "habitat loss through forest clearance"],
    synonyms: ["deforestation", "clearing of woodland"],
    exampleBank: [
      {
        en: "Forest clearance for agriculture has reduced the habitat of many native species.",
        vi: "Việc phát quang rừng để làm nông nghiệp đã thu hẹp môi trường sống của nhiều loài bản địa.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p4" }],
    source: "PASSAGE_TEXT",
    learningPriority: "core",
    transferValue: "high",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-introduced-species",
    text: "introduced species",
    normalizedText: "introduced species",
    level: "C1",
    type: "noun phrase",
    meaningVi: "loài được đưa vào",
    simpleMeaningEn: "species brought by humans into a new place",
    contextMeaningEn:
      "These introduced species competed with kākāpō for food and habitat.",
    contextMeaningVi:
      "Những loài được đưa vào này cạnh tranh thức ăn và môi trường sống với kākāpō.",
    collocations: ["introduced species", "impact of introduced species"],
    synonyms: ["non-native species", "invasive species"],
    exampleBank: [
      {
        en: "Introduced species can disrupt ecosystems that evolved without them.",
        vi: "Các loài được đưa vào có thể làm rối loạn hệ sinh thái vốn tiến hóa mà không có chúng.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p4" }],
    source: "PASSAGE_TEXT",
    learningPriority: "core",
    transferValue: "high",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "lex-cautious-optimism",
    text: "cautious optimism",
    normalizedText: "cautious optimism",
    level: "C1-C2",
    type: "noun phrase",
    ipaUK: "/ˈkɔː.ʃəs ˈɒp.tɪ.mɪ.zəm/",
    ipaUS: "/ˈkɑː.ʃəs ˈɑːp.tə.mɪ.zəm/",
    meaningVi: "sự lạc quan thận trọng",
    simpleMeaningEn:
      "hopefulness mixed with care because the situation is still uncertain",
    contextMeaningEn:
      "This cautious optimism is tempered by the fact that any single disease outbreak could still threaten the species.",
    contextMeaningVi:
      "Sự lạc quan thận trọng này vẫn đi kèm với thực tế rằng chỉ một đợt dịch bệnh cũng có thể đe dọa loài này.",
    collocations: ["express cautious optimism", "a sense of cautious optimism"],
    synonyms: ["guarded hope", "tentative optimism"],
    exampleBank: [
      {
        en: "For the first time, there was cautious optimism about the species' future.",
        vi: "Lần đầu tiên, có sự lạc quan thận trọng về tương lai của loài này.",
      },
    ],
    occurrences: [{ passageNumber: 1, paragraphId: "p6" }],
    source: "PASSAGE_TEXT",
    learningPriority: "core",
    transferValue: "high",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
];

const kakapoPassageMaps: PassageMapItemV2[] = [
  {
    id: "map-p1",
    passageNumber: 1,
    paragraphId: "p1",
    titleEn: "Species profile",
    titleVi: "Giới thiệu loài",
    mainIdeaEn:
      "Introduces the kākāpō as a unique, critically endangered, flightless parrot native to New Zealand.",
    mainIdeaVi:
      "Giới thiệu kākāpō là một loài vẹt độc đáo, không biết bay và đang cực kỳ nguy cấp, đặc hữu của New Zealand.",
    practiceGistEn:
      "This paragraph introduces the kākāpō and gives a general physical description.",
    practiceGistVi:
      "Đoạn này giới thiệu kākāpō và mô tả khái quát về ngoại hình của nó.",
    writerMove:
      "The writer opens with a striking identity statement to establish why the species matters before describing it in detail.",
    writerMoveVi:
      "Người viết mở đầu bằng một tuyên bố nổi bật để khẳng định tầm quan trọng của loài trước khi mô tả chi tiết.",
    transitionFromPrevious:
      "This is the opening paragraph, so there is no previous paragraph to transition from.",
    transitionFromPreviousVi:
      "Đây là đoạn mở đầu nên chưa có đoạn trước để chuyển ý.",
    transitionToNext:
      "After establishing what the kākāpō is, the passage moves on to describe how it lives day to day.",
    transitionToNextVi:
      "Sau khi giới thiệu kākāpō là gì, đoạn văn chuyển sang mô tả cách nó sống hàng ngày.",
    beginnerTip:
      "Look for the first sentence of a paragraph — it usually states the main idea.",
    beginnerTipVi: "Hãy chú ý câu đầu tiên của đoạn văn — nó thường nêu ý chính.",
    totalSentenceCount: 4,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "map-p2",
    passageNumber: 1,
    paragraphId: "p2",
    titleEn: "Lifestyle and diet",
    titleVi: "Lối sống và chế độ ăn",
    mainIdeaEn:
      "Describes the kākāpō's solitary, ground-based lifestyle and entirely plant-based diet.",
    mainIdeaVi:
      "Mô tả lối sống đơn độc, chủ yếu trên mặt đất và chế độ ăn hoàn toàn từ thực vật của kākāpō.",
    practiceGistEn:
      "This paragraph describes how the kākāpō lives day to day.",
    practiceGistVi:
      "Đoạn này mô tả cách kākāpō sinh hoạt hàng ngày.",
    writerMove:
      "The writer uses concrete behavioural details (climbing, leaping, gliding) to make the bird's unusual movement vivid.",
    writerMoveVi:
      "Người viết dùng các chi tiết hành vi cụ thể để làm nổi bật cách di chuyển khác thường của loài chim.",
    transitionFromPrevious:
      "The previous paragraph identifies what the kākāpō is; this paragraph explains how it lives day to day.",
    transitionFromPreviousVi:
      "Đoạn trước giới thiệu kākāpō là loài gì; đoạn này giải thích nó sống ra sao hằng ngày.",
    transitionToNext:
      "Having covered daily life, the passage turns to the more vulnerable topic of breeding.",
    transitionToNextVi:
      "Sau khi đề cập đến đời sống hàng ngày, đoạn văn chuyển sang chủ đề sinh sản dễ tổn thương hơn.",
    totalSentenceCount: 4,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "map-p3",
    passageNumber: 1,
    paragraphId: "p3",
    titleEn: "Breeding and vulnerability",
    titleVi: "Sinh sản và điểm yếu",
    mainIdeaEn:
      "Explains the kākāpō's irregular breeding pattern and why unattended nests are easy targets for predators.",
    mainIdeaVi:
      "Giải thích kiểu sinh sản không đều đặn của kākāpō và lý do tổ không được trông coi dễ bị kẻ săn mồi tấn công.",
    practiceGistEn:
      "This paragraph explains how kākāpō breed and why their eggs and chicks are often at risk.",
    practiceGistVi:
      "Đoạn này giải thích cách kākāpō sinh sản và vì sao trứng, chim non của chúng thường gặp nguy hiểm.",
    writerMove:
      "The writer links breeding biology directly to vulnerability, foreshadowing the conservation threats discussed later.",
    writerMoveVi:
      "Người viết liên kết trực tiếp sinh học sinh sản với sự dễ tổn thương, báo trước các mối đe dọa bảo tồn được đề cập sau.",
    transitionFromPrevious:
      "Having described daily behaviour, the writer now narrows the focus to the more fragile topic of breeding.",
    transitionFromPreviousVi:
      "Sau khi mô tả hành vi hằng ngày, tác giả thu hẹp trọng tâm sang chủ đề sinh sản dễ tổn thương hơn.",
    transitionToNext:
      "The passage then steps back in time to explain how this vulnerability turned into a historical crisis.",
    transitionToNextVi:
      "Đoạn văn sau đó quay ngược thời gian để giải thích sự tổn thương này đã trở thành khủng hoảng lịch sử như thế nào.",
    totalSentenceCount: 4,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "map-p4",
    passageNumber: 1,
    paragraphId: "p4",
    titleEn: "Threats and historical decline",
    titleVi: "Mối đe dọa và sự suy giảm trong lịch sử",
    mainIdeaEn:
      "Traces how introduced predators caused a catastrophic decline in kākāpō numbers after human settlement.",
    mainIdeaVi:
      "Trình bày cách các loài săn mồi du nhập gây ra sự suy giảm nghiêm trọng số lượng kākāpō sau khi con người đến định cư.",
    practiceGistEn:
      "This paragraph explains why the kākāpō population declined so sharply after people arrived in New Zealand.",
    practiceGistVi:
      "Đoạn này giải thích vì sao số lượng kākāpō suy giảm mạnh sau khi con người đến New Zealand.",
    writerMove:
      "The writer moves chronologically, contrasting the pre-human environment with the arrival of predators to explain cause and effect.",
    writerMoveVi:
      "Người viết trình bày theo trình tự thời gian, đối chiếu môi trường trước khi có con người với sự xuất hiện của kẻ săn mồi để giải thích quan hệ nhân quả.",
    transitionFromPrevious:
      "The previous paragraph shows why nests are biologically vulnerable; this paragraph shows how human settlement made that vulnerability much worse.",
    transitionFromPreviousVi:
      "Đoạn trước cho thấy vì sao tổ chim dễ tổn thương về mặt sinh học; đoạn này cho thấy việc con người đến định cư đã khiến tình trạng đó tệ hơn nhiều.",
    transitionToNext:
      "Having established the crisis, the passage moves on to describe the conservation response.",
    transitionToNextVi:
      "Sau khi trình bày cuộc khủng hoảng, đoạn văn chuyển sang mô tả phản ứng bảo tồn.",
    totalSentenceCount: 6,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "map-p5",
    passageNumber: 1,
    paragraphId: "p5",
    titleEn: "Conservation programme",
    titleVi: "Chương trình bảo tồn",
    mainIdeaEn:
      "Outlines the Kākāpō Recovery Programme's key strategies: predator-free islands, individual tracking and supplementary feeding.",
    mainIdeaVi:
      "Trình bày các chiến lược chính của Chương trình Phục hồi Kākāpō: đảo không có kẻ săn mồi, theo dõi từng cá thể và cho ăn bổ sung.",
    practiceGistEn:
      "This paragraph describes the conservation programme created to help the kākāpō population recover.",
    practiceGistVi:
      "Đoạn này mô tả chương trình bảo tồn được lập ra để giúp số lượng kākāpō phục hồi.",
    writerMove:
      "The writer lists concrete, specific interventions to demonstrate the scale and precision of the recovery effort.",
    writerMoveVi:
      "Người viết liệt kê các biện pháp can thiệp cụ thể để thể hiện quy mô và độ chính xác của nỗ lực phục hồi.",
    transitionFromPrevious:
      "After describing the historical collapse, the writer moves from the problem to the first organised rescue effort.",
    transitionFromPreviousVi:
      "Sau khi mô tả sự suy giảm trong lịch sử, tác giả chuyển từ vấn đề sang nỗ lực cứu hộ có tổ chức đầu tiên.",
    transitionToNext:
      "The passage closes by evaluating how effective these efforts have been so far.",
    transitionToNextVi:
      "Đoạn văn kết thúc bằng việc đánh giá hiệu quả của những nỗ lực này cho đến nay.",
    totalSentenceCount: 4,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "map-p6",
    passageNumber: 1,
    paragraphId: "p6",
    titleEn: "Current status and outlook",
    titleVi: "Tình trạng hiện tại và triển vọng",
    mainIdeaEn:
      "Summarises the population's recovery, the ongoing risk from low genetic diversity, and cautious optimism for the future.",
    mainIdeaVi:
      "Tóm tắt sự phục hồi số lượng, rủi ro liên tục từ sự đa dạng di truyền thấp, và sự lạc quan thận trọng về tương lai.",
    practiceGistEn:
      "This paragraph looks at the kākāpō's current population status and the risks that remain.",
    practiceGistVi:
      "Đoạn này nói về tình trạng hiện tại của quần thể kākāpō và những rủi ro còn tồn tại.",
    writerMove:
      "The writer balances a positive statistic with a cautionary explanation, reflecting the passage's overall measured tone.",
    writerMoveVi:
      "Người viết cân bằng giữa số liệu tích cực và lời giải thích thận trọng, phản ánh giọng điệu cân nhắc chung của đoạn văn.",
    transitionFromPrevious:
      "Having outlined the recovery programme's strategies, the writer now evaluates how effective those strategies have been.",
    transitionFromPreviousVi:
      "Sau khi trình bày các chiến lược của chương trình phục hồi, tác giả đánh giá mức độ hiệu quả của những chiến lược đó.",
    beginnerTip:
      "The final paragraph often signals the writer's overall stance — look for words like 'however' or 'nevertheless'.",
    beginnerTipVi:
      "Đoạn cuối thường thể hiện quan điểm tổng thể của người viết — hãy chú ý các từ như 'tuy nhiên' hoặc 'dù vậy'.",
    totalSentenceCount: 5,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
];

const kakapoSentenceBreakdowns: SentenceBreakdownV2[] = [
  {
    id: "sb-p1-1",
    passageNumber: 1,
    paragraphId: "p1",
    original:
      "The kākāpō is a nocturnal, flightless parrot that is critically endangered and one of New Zealand's unique treasures.",
    simpleEnglish:
      "The kākāpō is a parrot from New Zealand. It is active at night, cannot fly, and is in serious danger of extinction.",
    vietnamese:
      "Kākāpō là một loài vẹt của New Zealand. Nó hoạt động về đêm, không biết bay và đang có nguy cơ tuyệt chủng nghiêm trọng.",
    practiceHelpEn:
      "This sentence links three separate facts about the kākāpō using 'that' and 'and' — read each of the three parts in turn rather than as one continuous description.",
    practiceHelpVi:
      "Câu này nối ba thông tin riêng biệt về kākāpō bằng 'that' và 'and' — hãy đọc từng phần một thay vì xem đây là một mô tả liên tục.",
    chunks: [
      {
        text: "The kākāpō is a nocturnal, flightless parrot",
        meaningVi: "Kākāpō là một loài vẹt hoạt động về đêm và không biết bay",
      },
      {
        text: "that is critically endangered",
        meaningVi: "đang bị đe dọa tuyệt chủng nghiêm trọng",
      },
      {
        text: "and one of New Zealand's unique treasures",
        meaningVi: "và là một trong những báu vật độc đáo của New Zealand",
      },
    ],
    grammarSkeleton: "Subject + is + noun phrase + relative clause.",
    readingFunction:
      "This opening sentence introduces the species and its conservation importance.",
    readingFunctionVi:
      "Câu mở đầu giới thiệu loài vật và tầm quan trọng bảo tồn của nó.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "sb-p1-2",
    passageNumber: 1,
    paragraphId: "p1",
    original:
      "The kākāpō, also known as the owl parrot, is a large, forest-dwelling bird, with a pale owl-like face.",
    simpleEnglish:
      "The kākāpō is also called the owl parrot. It is a large bird that lives in the forest and has a pale, owl-like face.",
    vietnamese:
      "Kākāpō còn được gọi là vẹt cú. Đây là một loài chim lớn sống trong rừng và có khuôn mặt nhạt màu giống cú.",
    practiceHelpEn:
      "This sentence packs in three things about the kākāpō: an alternative name, then two more descriptions separated by commas — one about its size and habitat, another about its appearance. Treat each comma-separated part as a separate piece of information.",
    practiceHelpVi:
      "Câu này gói gọn ba thông tin về kākāpō: một tên gọi khác, sau đó là hai mô tả nữa được ngăn cách bằng dấu phẩy — một về kích thước và môi trường sống, một về ngoại hình. Hãy xem mỗi phần được ngăn cách bằng dấu phẩy là một thông tin riêng biệt.",
    chunks: [
      {
        text: "The kākāpō, also known as the owl parrot,",
        meaningVi: "Kākāpō, còn được gọi là vẹt cú,",
      },
      {
        text: "is a large, forest-dwelling bird,",
        meaningVi: "là một loài chim lớn sống trong rừng,",
      },
      {
        text: "with a pale owl-like face",
        meaningVi: "có khuôn mặt nhạt màu giống cú",
      },
    ],
    grammarSkeleton:
      "Subject + appositive phrase + is + noun phrase + with + feature.",
    readingFunction:
      "This sentence gives the bird's other name and a first visual description.",
    readingFunctionVi:
      "Câu này nêu tên gọi khác của loài chim và mô tả ngoại hình đầu tiên.",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "sb-p1-3",
    passageNumber: 1,
    paragraphId: "p1",
    original:
      "Up to 64 cm in length, it has predominantly yellow-green feathers, forward-facing eyes, a large grey beak, large blue feet, and relatively short wings and tail.",
    simpleEnglish:
      "It can grow up to 64 cm long. It is mostly yellow-green, with forward-facing eyes, a large grey beak, large blue feet, and short wings and tail.",
    vietnamese:
      "Nó có thể dài tới 64 cm. Nó chủ yếu có màu vàng xanh, mắt hướng về phía trước, mỏ xám lớn, chân xanh lớn, cùng cánh và đuôi tương đối ngắn.",
    practiceHelpEn:
      "This sentence is a list of six physical features joined by commas and 'and' — read it feature by feature, matching each noun (feathers, eyes, beak, feet, wings and tail) to the adjective right before it.",
    practiceHelpVi:
      "Câu này là một danh sách sáu đặc điểm ngoại hình, nối bằng dấu phẩy và 'and' — hãy đọc từng đặc điểm một, khớp mỗi danh từ (lông, mắt, mỏ, chân, cánh và đuôi) với tính từ đứng ngay trước nó.",
    chunks: [
      {
        text: "Up to 64 cm in length,",
        meaningVi: "Dài tới 64 cm,",
      },
      {
        text: "it has predominantly yellow-green feathers, forward-facing eyes,",
        meaningVi: "nó có bộ lông chủ yếu màu vàng xanh, mắt hướng về phía trước,",
      },
      {
        text: "a large grey beak, large blue feet,",
        meaningVi: "mỏ xám lớn, chân xanh lớn,",
      },
      {
        text: "and relatively short wings and tail",
        meaningVi: "và cánh, đuôi tương đối ngắn",
      },
    ],
    grammarSkeleton:
      "Fronted measurement phrase + subject + has + list of physical features.",
    readingFunction:
      "This sentence lists physical details and is mainly descriptive rather than argumentative.",
    readingFunctionVi:
      "Câu này liệt kê các chi tiết ngoại hình và chủ yếu mang tính mô tả chứ không phải lập luận.",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "sb-p1-4",
    passageNumber: 1,
    paragraphId: "p1",
    original:
      "It is the world's only flightless parrot, and is also possibly one of the world's longest-living birds, with a reported lifespan of up to 100 years.",
    simpleEnglish:
      "The kākāpō is the only parrot in the world that cannot fly. It may also be one of the longest-living birds, sometimes living up to 100 years.",
    vietnamese:
      "Kākāpō là loài vẹt duy nhất trên thế giới không biết bay. Nó cũng có thể là một trong những loài chim sống lâu nhất, đôi khi sống tới 100 năm.",
    practiceHelpEn:
      "This sentence makes two separate claims joined by 'and' — one about the kākāpō's ability to fly, the other about how long it may live. Treat them as two independent pieces of information rather than one continuous idea.",
    practiceHelpVi:
      "Câu này đưa ra hai luận điểm riêng biệt nối bằng 'and' — một về khả năng bay của kākāpō, một về việc nó có thể sống được bao lâu. Hãy xem đây là hai thông tin độc lập thay vì một ý liên tục.",
    chunks: [
      {
        text: "It is the world's only flightless parrot",
        meaningVi: "Đây là loài vẹt duy nhất trên thế giới không biết bay",
      },
      {
        text: "and is also possibly one of the world's longest-living birds",
        meaningVi:
          "và cũng có thể là một trong những loài chim sống lâu nhất thế giới",
      },
      {
        text: "with a reported lifespan of up to 100 years",
        meaningVi: "với tuổi thọ được ghi nhận lên tới 100 năm",
      },
    ],
    grammarSkeleton:
      "Subject + is + noun phrase, and + is + noun phrase + prepositional phrase.",
    readingFunction:
      "This sentence adds two further distinguishing facts about the species to build background knowledge.",
    readingFunctionVi:
      "Câu này bổ sung hai đặc điểm nổi bật khác của loài để xây dựng kiến thức nền.",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "sb-p2-1",
    passageNumber: 1,
    paragraphId: "p2",
    original:
      "Kākāpō are solitary birds and tend to occupy the same home range for many years.",
    simpleEnglish:
      "Kākāpō live alone and usually stay in the same area for many years.",
    vietnamese:
      "Kākāpō sống đơn độc và thường ở trong cùng một khu vực sinh sống trong nhiều năm.",
    chunks: [
      { text: "Kākāpō are solitary birds", meaningVi: "Kākāpō là loài chim sống đơn độc" },
      {
        text: "and tend to occupy the same home range",
        meaningVi: "và thường chiếm giữ cùng một khu vực sinh sống",
      },
      { text: "for many years", meaningVi: "trong nhiều năm" },
    ],
    grammarSkeleton:
      "Subject + is + adjective, and + verb phrase + object + adverbial.",
    readingFunction:
      "This sentence introduces the bird's solitary lifestyle, a key behavioural trait.",
    readingFunctionVi:
      "Câu này giới thiệu lối sống đơn độc của loài chim, một đặc điểm hành vi quan trọng.",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "sb-p2-2",
    passageNumber: 1,
    paragraphId: "p2",
    original: "They forage on the ground and climb high into trees.",
    simpleEnglish:
      "They look for food on the ground and go up high into trees.",
    vietnamese: "Chúng kiếm ăn trên mặt đất và trèo lên cao trên cây.",
    practiceHelpEn:
      "This sentence names two different places the birds move through, joined by 'and' — read each half separately to see where each action happens.",
    practiceHelpVi:
      "Câu này nêu hai nơi khác nhau mà loài chim di chuyển qua, nối bằng 'and' — hãy đọc từng nửa câu riêng để biết hành động nào diễn ra ở đâu.",
    chunks: [
      { text: "They forage on the ground", meaningVi: "Chúng kiếm ăn trên mặt đất" },
      { text: "and climb high into trees", meaningVi: "và trèo lên cao trên cây" },
    ],
    grammarSkeleton: "Subject + verb phrase 1, and + verb phrase 2.",
    readingFunction:
      "This sentence names the two main places kākāpō move through in a typical day.",
    readingFunctionVi:
      "Câu này nêu hai nơi chính mà kākāpō di chuyển qua trong một ngày điển hình.",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "sb-p2-3",
    passageNumber: 1,
    paragraphId: "p2",
    original:
      "They often leap from trees and flap their wings, but at best manage a controlled descent to the ground.",
    simpleEnglish:
      "They often jump from trees and flap their wings, but they can only glide down to the ground in a controlled way, not truly fly.",
    vietnamese:
      "Chúng thường nhảy khỏi cây và vỗ cánh, nhưng chỉ có thể lượn xuống đất một cách có kiểm soát, chứ không thực sự bay được.",
    practiceHelpEn:
      "Notice the contrast word 'but' — it signals a limit on what flapping their wings can achieve; read the second half to see exactly what kind of movement results.",
    practiceHelpVi:
      "Chú ý từ tương phản 'but' — nó cho thấy giới hạn của việc vỗ cánh; hãy đọc nửa sau để biết chính xác kiểu chuyển động nào là kết quả.",
    chunks: [
      {
        text: "They often leap from trees and flap their wings,",
        meaningVi: "Chúng thường nhảy khỏi cây và vỗ cánh,",
      },
      {
        text: "but at best manage a controlled descent",
        meaningVi: "nhưng tốt nhất chỉ có thể hạ xuống một cách có kiểm soát",
      },
      { text: "to the ground", meaningVi: "xuống mặt đất" },
    ],
    grammarSkeleton:
      "Subject + verb phrase 1, and + verb phrase 2, but + at best + verb phrase 3.",
    readingFunction:
      "This sentence uses 'but' to limit the previous claim about climbing, clarifying what their movement cannot achieve.",
    readingFunctionVi:
      "Câu này dùng 'but' để giới hạn lại ý vừa nêu về việc leo trèo, làm rõ điều mà chuyển động của chúng không thể đạt được.",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "sb-p2-4",
    passageNumber: 1,
    paragraphId: "p2",
    original:
      "They are entirely vegetarian, with their diet including the leaves, roots and bark of trees as well as bulbs, and fern fronds.",
    simpleEnglish:
      "They eat only plants. Their food includes tree leaves, roots and bark, as well as bulbs and fern fronds.",
    vietnamese:
      "Chúng chỉ ăn thực vật. Thức ăn của chúng gồm lá, rễ và vỏ cây, cùng với củ và lá dương xỉ non.",
    practiceHelpEn:
      "After 'diet including', the sentence lists several plant parts joined by commas and 'as well as' — read through the whole list in order rather than stopping at the first item.",
    practiceHelpVi:
      "Sau 'diet including', câu liệt kê nhiều bộ phận thực vật khác nhau, nối bằng dấu phẩy và 'as well as' — hãy đọc hết cả danh sách theo thứ tự thay vì chỉ dừng ở mục đầu tiên.",
    chunks: [
      { text: "They are entirely vegetarian,", meaningVi: "Chúng hoàn toàn ăn thực vật," },
      {
        text: "with their diet including the leaves, roots and bark of trees",
        meaningVi: "với chế độ ăn gồm lá, rễ và vỏ cây",
      },
      {
        text: "as well as bulbs, and fern fronds",
        meaningVi: "cũng như củ và lá dương xỉ non",
      },
    ],
    grammarSkeleton:
      "Subject + is + adjective, + with + noun phrase (list joined by 'and'/'as well as').",
    readingFunction:
      "This closing sentence of the paragraph specifies exactly what kākāpō eat, in list form.",
    readingFunctionVi:
      "Câu cuối của đoạn nêu cụ thể kākāpō ăn gì, dưới dạng danh sách.",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "sb-p3-1",
    passageNumber: 1,
    paragraphId: "p3",
    original:
      "The female kākāpō has to spend long periods away from the nest searching for food, which leaves the unattended eggs and chicks particularly vulnerable to predators.",
    simpleEnglish:
      "Female kākāpō must leave the nest for long periods to find food. This means the eggs and chicks are often left alone and are in serious danger from predators.",
    vietnamese:
      "Kākāpō cái phải rời tổ trong thời gian dài để tìm thức ăn. Điều này khiến trứng và chim non thường bị bỏ lại một mình và gặp nguy hiểm nghiêm trọng từ những kẻ săn mồi.",
    practiceHelpEn:
      "This sentence has two parts joined by 'which': first an action the female takes and her reason for it, then a consequence for the eggs and chicks left behind. Identify the action, then its reason, before moving to what that leads to.",
    practiceHelpVi:
      "Câu này có hai phần nối bằng 'which': trước tiên là một hành động của chim cái và lý do của hành động đó, sau đó là hậu quả đối với trứng và chim non bị bỏ lại. Hãy xác định hành động, rồi đến lý do, trước khi chuyển sang hậu quả mà điều đó dẫn tới.",
    chunks: [
      {
        text: "The female kākāpō has to spend long periods away from the nest",
        meaningVi: "Kākāpō cái phải dành thời gian dài xa tổ",
      },
      { text: "searching for food", meaningVi: "để tìm kiếm thức ăn" },
      {
        text: "which leaves the unattended eggs and chicks particularly vulnerable to predators",
        meaningVi:
          "khiến trứng và chim non không được trông coi trở nên đặc biệt dễ bị tổn thương trước những kẻ săn mồi",
      },
    ],
    grammarSkeleton:
      "Subject + has to + verb phrase + adverbial, + non-defining relative clause.",
    readingFunction:
      "This sentence explains why kākāpō nests are especially vulnerable, supporting the paragraph's main idea.",
    readingFunctionVi:
      "Câu này giải thích tại sao tổ của kākāpō đặc biệt dễ bị tổn thương, hỗ trợ ý chính của đoạn văn.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "sb-p3-2",
    passageNumber: 1,
    paragraphId: "p3",
    original:
      "Kākāpō breed in summer and autumn, but only in years when food is plentiful.",
    simpleEnglish:
      "Kākāpō breed in summer and autumn, but this only happens in years when there is plenty of food.",
    vietnamese:
      "Kākāpō sinh sản vào mùa hè và mùa thu, nhưng điều này chỉ xảy ra vào những năm có nhiều thức ăn.",
    chunks: [
      { text: "Kākāpō breed in summer and autumn,", meaningVi: "Kākāpō sinh sản vào mùa hè và mùa thu," },
      {
        text: "but only in years when food is plentiful",
        meaningVi: "nhưng chỉ vào những năm có nhiều thức ăn",
      },
    ],
    grammarSkeleton:
      "Subject + verb + time adverbial, but + only + adverbial clause (when...).",
    readingFunction:
      "This opening sentence introduces breeding timing and immediately narrows it with a condition.",
    readingFunctionVi:
      "Câu mở đầu giới thiệu thời điểm sinh sản và ngay lập tức thu hẹp lại bằng một điều kiện.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "sb-p3-3",
    passageNumber: 1,
    paragraphId: "p3",
    original:
      "Males play no part in incubation or chick-rearing - females alone incubate eggs and feed the chicks.",
    simpleEnglish:
      "Males do not help with incubating eggs or raising chicks at all — only females incubate the eggs and feed the chicks.",
    vietnamese:
      "Con đực không hề tham gia vào việc ấp trứng hay nuôi chim non — chỉ có con cái mới ấp trứng và cho chim non ăn.",
    chunks: [
      {
        text: "Males play no part in incubation or chick-rearing",
        meaningVi: "Con đực không tham gia vào việc ấp trứng hay nuôi chim non",
      },
      {
        text: "- females alone incubate eggs and feed the chicks",
        meaningVi: "- chỉ con cái mới ấp trứng và cho chim non ăn",
      },
    ],
    grammarSkeleton:
      "Subject + verb + negative object, dash + contrasting subject + alone + verb phrase.",
    readingFunction:
      "This sentence contrasts male and female roles, using a dash to add the corrective second half.",
    readingFunctionVi:
      "Câu này đối chiếu vai trò của con đực và con cái, dùng dấu gạch ngang để bổ sung nửa câu điều chỉnh lại.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "sb-p3-4",
    passageNumber: 1,
    paragraphId: "p3",
    original:
      "The 1-4 eggs are laid in soil, which is repeatedly turned over before and during incubation.",
    simpleEnglish:
      "The 1 to 4 eggs are laid in soil, and this soil is turned over again and again, both before and during incubation.",
    vietnamese:
      "1 đến 4 quả trứng được đẻ trong đất, và lớp đất này được lật đi lật lại nhiều lần, cả trước và trong khi ấp trứng.",
    practiceHelpEn:
      "This sentence has two parts joined by 'which': first the eggs' location, then what happens to that material afterward. Notice how 'laid in' introduces the location before the relative clause continues the idea.",
    practiceHelpVi:
      "Câu này có hai phần nối bằng 'which': trước tiên là vị trí đặt trứng, sau đó là điều xảy ra với nơi đó. Chú ý cách 'laid in' giới thiệu vị trí trước khi mệnh đề quan hệ tiếp tục ý.",
    chunks: [
      { text: "The 1-4 eggs are laid in soil,", meaningVi: "1 đến 4 quả trứng được đẻ trong đất," },
      {
        text: "which is repeatedly turned over",
        meaningVi: "lớp đất này được lật đi lật lại nhiều lần",
      },
      { text: "before and during incubation", meaningVi: "cả trước và trong khi ấp trứng" },
    ],
    grammarSkeleton:
      "Subject + passive verb + location, + non-defining relative clause (which...).",
    readingFunction:
      "This sentence adds a physical detail about the nest that the relative clause then elaborates on.",
    readingFunctionVi:
      "Câu này bổ sung một chi tiết vật lý về tổ, được mệnh đề quan hệ triển khai thêm.",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "sb-p4-1",
    passageNumber: 1,
    paragraphId: "p4",
    original:
      "This changed when Polynesian settlers introduced the kiore, a small Pacific rat, roughly seven hundred years ago.",
    simpleEnglish:
      "This situation changed when Polynesian settlers brought a small rat called the kiore to New Zealand about seven hundred years ago.",
    vietnamese:
      "Tình hình thay đổi khi những người định cư Polynesia mang theo loài chuột nhỏ gọi là kiore đến khoảng bảy trăm năm trước.",
    chunks: [
      { text: "This changed", meaningVi: "Điều này đã thay đổi" },
      {
        text: "when Polynesian settlers introduced the kiore, a small Pacific rat",
        meaningVi:
          "khi những người định cư Polynesia mang theo loài kiore, một loài chuột nhỏ ở Thái Bình Dương",
      },
      { text: "roughly seven hundred years ago", meaningVi: "khoảng bảy trăm năm trước" },
    ],
    grammarSkeleton: "Subject + verb + adverbial clause (when...).",
    readingFunction:
      "This sentence marks the historical turning point when kākāpō first faced predator threats.",
    readingFunctionVi:
      "Câu này đánh dấu bước ngoặt lịch sử khi kākāpō lần đầu đối mặt với mối đe dọa từ kẻ săn mồi.",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "sb-p4-2",
    passageNumber: 1,
    paragraphId: "p4",
    original:
      "Kākāpō numbers collapsed from an estimated population in the hundreds of thousands to just a few dozen individuals by the mid-1990s.",
    simpleEnglish:
      "The kākāpō population fell from hundreds of thousands of birds to only a few dozen by the mid-1990s.",
    vietnamese:
      "Số lượng kākāpō đã giảm từ hàng trăm nghìn con xuống chỉ còn vài chục cá thể vào giữa những năm 1990.",
    chunks: [
      { text: "Kākāpō numbers collapsed", meaningVi: "Số lượng kākāpō sụp đổ" },
      {
        text: "from an estimated population in the hundreds of thousands",
        meaningVi: "từ số lượng ước tính hàng trăm nghìn con",
      },
      {
        text: "to just a few dozen individuals by the mid-1990s",
        meaningVi: "xuống chỉ còn vài chục cá thể vào giữa những năm 1990",
      },
    ],
    grammarSkeleton:
      "Subject + verb + prepositional phrase (from X to Y) + time adverbial.",
    readingFunction:
      "This sentence quantifies the severity of the population decline described in the paragraph.",
    readingFunctionVi:
      "Câu này định lượng mức độ nghiêm trọng của sự suy giảm dân số được mô tả trong đoạn văn.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "sb-p4-3",
    passageNumber: 1,
    paragraphId: "p4",
    original:
      "Before humans arrived in New Zealand, the kākāpō had no natural land predators and could safely nest on the ground.",
    simpleEnglish:
      "Before people came to New Zealand, kākāpō had no natural predators on land, so they could safely build nests on the ground.",
    vietnamese:
      "Trước khi con người đến New Zealand, kākāpō không có kẻ săn mồi tự nhiên nào trên cạn, nên chúng có thể làm tổ an toàn trên mặt đất.",
    chunks: [
      { text: "Before humans arrived in New Zealand,", meaningVi: "Trước khi con người đến New Zealand," },
      {
        text: "the kākāpō had no natural land predators",
        meaningVi: "kākāpō không có kẻ săn mồi tự nhiên nào trên cạn",
      },
      { text: "and could safely nest on the ground", meaningVi: "và có thể làm tổ an toàn trên mặt đất" },
    ],
    grammarSkeleton:
      "Time adverbial clause (Before...) + subject + verb phrase 1, and + verb phrase 2.",
    readingFunction:
      "This opening sentence establishes the safe baseline situation before the paragraph introduces the change that disrupted it.",
    readingFunctionVi:
      "Câu mở đầu thiết lập tình trạng an toàn ban đầu trước khi đoạn văn giới thiệu sự thay đổi làm xáo trộn nó.",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "sb-p4-4",
    passageNumber: 1,
    paragraphId: "p4",
    original:
      "European settlers later introduced stoats, cats and other mammalian predators, which hunted kākāpō and their eggs with devastating speed.",
    simpleEnglish:
      "Later, European settlers brought stoats, cats and other mammal predators, which hunted kākāpō and their eggs very quickly and destructively.",
    vietnamese:
      "Sau đó, những người định cư châu Âu mang theo chồn ecmin, mèo và các loài thú săn mồi khác, chúng săn bắt kākāpō và trứng của chúng với tốc độ tàn phá nhanh chóng.",
    chunks: [
      {
        text: "European settlers later introduced stoats, cats and other mammalian predators,",
        meaningVi: "Người định cư châu Âu sau đó mang theo chồn ecmin, mèo và các loài thú săn mồi khác,",
      },
      {
        text: "which hunted kākāpō and their eggs",
        meaningVi: "chúng săn bắt kākāpō và trứng của chúng",
      },
      { text: "with devastating speed", meaningVi: "với tốc độ tàn phá nhanh chóng" },
    ],
    grammarSkeleton:
      "Subject + verb + object list, + non-defining relative clause (which...) + adverbial.",
    readingFunction:
      "This sentence adds a second wave of introduced predators, building on the first wave named in the previous sentence.",
    readingFunctionVi:
      "Câu này bổ sung làn sóng thứ hai của các loài săn mồi du nhập, tiếp nối làn sóng đầu tiên đã nêu ở câu trước.",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "sb-p4-5",
    passageNumber: 1,
    paragraphId: "p4",
    original:
      "Widespread forest clearance for farming further destroyed the kākāpō's natural habitat, while these introduced species competed with the birds for food.",
    simpleEnglish:
      "Large-scale forest clearing for farming also destroyed the kākāpō's natural habitat, while the introduced animals competed with the birds for food.",
    vietnamese:
      "Việc phá rừng trên diện rộng để làm nông nghiệp cũng phá hủy môi trường sống tự nhiên của kākāpō, trong khi các loài du nhập cạnh tranh thức ăn với loài chim này.",
    chunks: [
      {
        text: "Widespread forest clearance for farming further destroyed the kākāpō's natural habitat,",
        meaningVi: "Việc phá rừng trên diện rộng để làm nông nghiệp cũng phá hủy môi trường sống tự nhiên của kākāpō,",
      },
      {
        text: "while these introduced species competed with the birds for food",
        meaningVi: "trong khi các loài du nhập cạnh tranh thức ăn với loài chim này",
      },
    ],
    grammarSkeleton: "Subject + verb + object, while + subject + verb + prepositional phrase.",
    readingFunction:
      "This sentence adds two more compounding pressures — habitat loss and food competition — using 'while' to show them happening at the same time.",
    readingFunctionVi:
      "Câu này bổ sung thêm hai áp lực cộng dồn — mất môi trường sống và cạnh tranh thức ăn — dùng 'while' để cho thấy chúng diễn ra cùng lúc.",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "sb-p4-6",
    passageNumber: 1,
    paragraphId: "p4",
    original:
      "Because the species is flightless, ground-nesting and slow to reproduce, it had almost no defence against these new threats.",
    simpleEnglish:
      "Because kākāpō cannot fly, nest on the ground, and reproduce slowly, they had almost no way to defend themselves against these new threats.",
    vietnamese:
      "Vì loài này không biết bay, làm tổ trên mặt đất và sinh sản chậm, chúng gần như không có cách nào tự vệ trước những mối đe dọa mới này.",
    chunks: [
      {
        text: "Because the species is flightless, ground-nesting and slow to reproduce,",
        meaningVi: "Vì loài này không biết bay, làm tổ trên mặt đất và sinh sản chậm,",
      },
      {
        text: "it had almost no defence against these new threats",
        meaningVi: "chúng gần như không có cách nào tự vệ trước những mối đe dọa mới này",
      },
    ],
    grammarSkeleton:
      "Adverbial clause (Because... + three-item list) + subject + verb + object.",
    readingFunction:
      "This sentence sums up why the earlier-listed traits made the species so vulnerable, just before the paragraph states the numerical result.",
    readingFunctionVi:
      "Câu này tóm tắt lý do các đặc điểm đã nêu khiến loài này dễ tổn thương, ngay trước khi đoạn văn nêu kết quả bằng số liệu.",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "sb-p5-1",
    passageNumber: 1,
    paragraphId: "p5",
    original:
      "In 1995, New Zealand's Department of Conservation launched the Kākāpō Recovery Programme to save the species from extinction.",
    simpleEnglish:
      "In 1995, New Zealand's government conservation department started the Kākāpō Recovery Programme to stop the species from going extinct.",
    vietnamese:
      "Năm 1995, Cục Bảo tồn New Zealand đã khởi động Chương trình Phục hồi Kākāpō để cứu loài này khỏi nguy cơ tuyệt chủng.",
    chunks: [
      {
        text: "In 1995, New Zealand's Department of Conservation launched the Kākāpō Recovery Programme",
        meaningVi:
          "Năm 1995, Cục Bảo tồn New Zealand đã khởi động Chương trình Phục hồi Kākāpō",
      },
      { text: "to save the species from extinction", meaningVi: "để cứu loài này khỏi tuyệt chủng" },
    ],
    grammarSkeleton:
      "Time adverbial + subject + verb + object + infinitive of purpose.",
    readingFunction:
      "This sentence introduces the conservation programme that is the focus of the paragraph.",
    readingFunctionVi:
      "Câu này giới thiệu chương trình bảo tồn là trọng tâm của đoạn văn.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "sb-p5-2",
    passageNumber: 1,
    paragraphId: "p5",
    original:
      "Conservationists relocated every known surviving bird to predator-free offshore islands, including Whenua Hou and Anchor Island, where introduced predators have been eliminated.",
    simpleEnglish:
      "Conservationists moved every surviving bird to offshore islands with no predators, including Whenua Hou and Anchor Island, where introduced predators have been removed.",
    vietnamese:
      "Các nhà bảo tồn đã di chuyển tất cả các cá thể còn sống sót đến các đảo ngoài khơi không có kẻ săn mồi, bao gồm Whenua Hou và Anchor Island, nơi các loài săn mồi du nhập đã bị loại bỏ.",
    chunks: [
      {
        text: "Conservationists relocated every known surviving bird to predator-free offshore islands,",
        meaningVi: "Các nhà bảo tồn đã di chuyển tất cả cá thể còn sống sót đến các đảo ngoài khơi không có kẻ săn mồi,",
      },
      { text: "including Whenua Hou and Anchor Island,", meaningVi: "bao gồm Whenua Hou và Anchor Island," },
      {
        text: "where introduced predators have been eliminated",
        meaningVi: "nơi các loài săn mồi du nhập đã bị loại bỏ",
      },
    ],
    grammarSkeleton:
      "Subject + verb + object + prepositional phrase, including + examples, + relative clause (where...).",
    readingFunction:
      "This sentence describes the first key strategy of the recovery programme: relocation to safe islands.",
    readingFunctionVi:
      "Câu này mô tả chiến lược đầu tiên của chương trình phục hồi: di dời đến các đảo an toàn.",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "sb-p5-3",
    passageNumber: 1,
    paragraphId: "p5",
    original:
      "Each kākāpō is individually named and fitted with a small radio transmitter so that rangers can monitor its health, movements and breeding activity around the clock.",
    simpleEnglish:
      "Every kākāpō has its own name and wears a small radio transmitter, so rangers can watch its health, movements and breeding activity all the time.",
    vietnamese:
      "Mỗi con kākāpō đều có tên riêng và được gắn một máy phát sóng radio nhỏ, để các kiểm lâm viên có thể theo dõi sức khỏe, sự di chuyển và hoạt động sinh sản của nó suốt ngày đêm.",
    chunks: [
      {
        text: "Each kākāpō is individually named and fitted with a small radio transmitter",
        meaningVi: "Mỗi con kākāpō đều có tên riêng và được gắn một máy phát sóng radio nhỏ",
      },
      {
        text: "so that rangers can monitor its health, movements and breeding activity",
        meaningVi: "để các kiểm lâm viên có thể theo dõi sức khỏe, sự di chuyển và hoạt động sinh sản của nó",
      },
      { text: "around the clock", meaningVi: "suốt ngày đêm" },
    ],
    grammarSkeleton:
      "Subject + passive verb 1 + and + passive verb 2, so that + subject + can + verb + object list.",
    readingFunction:
      "This sentence describes the second key strategy: individual tracking, and explains its purpose with 'so that'.",
    readingFunctionVi:
      "Câu này mô tả chiến lược thứ hai: theo dõi từng cá thể, và giải thích mục đích bằng 'so that'.",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "sb-p5-4",
    passageNumber: 1,
    paragraphId: "p5",
    original:
      "During breeding seasons, supplementary feeding stations are used to raise female body condition, which has been shown to significantly increase the number of eggs laid and chicks successfully raised.",
    simpleEnglish:
      "During breeding seasons, extra feeding stations help improve the females' body condition, and this has been shown to clearly increase how many eggs are laid and chicks are successfully raised.",
    vietnamese:
      "Trong mùa sinh sản, các trạm cho ăn bổ sung được sử dụng để cải thiện thể trạng của chim cái, và điều này đã được chứng minh làm tăng đáng kể số lượng trứng được đẻ và chim non được nuôi thành công.",
    chunks: [
      {
        text: "During breeding seasons, supplementary feeding stations are used to raise female body condition,",
        meaningVi: "Trong mùa sinh sản, các trạm cho ăn bổ sung được sử dụng để cải thiện thể trạng của chim cái,",
      },
      {
        text: "which has been shown to significantly increase",
        meaningVi: "điều này đã được chứng minh làm tăng đáng kể",
      },
      {
        text: "the number of eggs laid and chicks successfully raised",
        meaningVi: "số lượng trứng được đẻ và chim non được nuôi thành công",
      },
    ],
    grammarSkeleton:
      "Time adverbial + subject + passive verb + purpose infinitive, + non-defining relative clause (which...) + object.",
    readingFunction:
      "This closing sentence describes the third strategy — supplementary feeding — and states its measured effect.",
    readingFunctionVi:
      "Câu cuối đoạn mô tả chiến lược thứ ba — cho ăn bổ sung — và nêu hiệu quả đã được đo lường.",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "sb-p6-1",
    passageNumber: 1,
    paragraphId: "p6",
    original:
      "Thanks to decades of intensive management, the kākāpō population has slowly recovered from a low of around fifty birds to more than two hundred and fifty today.",
    simpleEnglish:
      "Because of decades of careful management, the kākāpō population has slowly grown from about fifty birds to more than two hundred and fifty today.",
    vietnamese:
      "Nhờ nhiều thập kỷ quản lý chặt chẽ, số lượng kākāpō đã dần phục hồi từ khoảng năm mươi con lên hơn hai trăm năm mươi con ngày nay.",
    chunks: [
      {
        text: "Thanks to decades of intensive management",
        meaningVi: "Nhờ nhiều thập kỷ quản lý chặt chẽ",
      },
      {
        text: "the kākāpō population has slowly recovered",
        meaningVi: "số lượng kākāpō đã dần phục hồi",
      },
      {
        text: "from a low of around fifty birds to more than two hundred and fifty today",
        meaningVi: "từ mức thấp khoảng năm mươi con lên hơn hai trăm năm mươi con ngày nay",
      },
    ],
    grammarSkeleton:
      "Prepositional phrase + subject + present perfect verb + prepositional phrase (from X to Y).",
    readingFunction:
      "This sentence presents the recovery trend that opens the paragraph's discussion of current status.",
    readingFunctionVi:
      "Câu này trình bày xu hướng phục hồi mở đầu phần thảo luận về tình trạng hiện tại của đoạn văn.",
    isEvidenceSentence: true,
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "sb-p6-2",
    passageNumber: 1,
    paragraphId: "p6",
    original:
      "Because the entire population descends from such a small number of survivors, genetic diversity is extremely limited, which reduces fertility and makes the birds more vulnerable to disease.",
    simpleEnglish:
      "Because all living kākāpō come from so few survivors, they have very little genetic diversity. This lowers fertility and makes the birds more likely to get sick.",
    vietnamese:
      "Vì toàn bộ quần thể hiện nay đều có nguồn gốc từ một số lượng rất ít cá thể sống sót, sự đa dạng di truyền cực kỳ hạn chế, làm giảm khả năng sinh sản và khiến loài chim này dễ mắc bệnh hơn.",
    chunks: [
      {
        text: "Because the entire population descends from such a small number of survivors",
        meaningVi: "Vì toàn bộ quần thể có nguồn gốc từ một số lượng rất ít cá thể sống sót",
      },
      {
        text: "genetic diversity is extremely limited",
        meaningVi: "sự đa dạng di truyền cực kỳ hạn chế",
      },
      {
        text: "which reduces fertility and makes the birds more vulnerable to disease",
        meaningVi: "điều này làm giảm khả năng sinh sản và khiến loài chim dễ mắc bệnh hơn",
      },
    ],
    grammarSkeleton:
      "Adverbial clause (Because...) + subject + verb + complement, + relative clause (which...).",
    readingFunction:
      "This sentence explains the genetic risk that underlies the paragraph's cautious tone about the species' future.",
    readingFunctionVi:
      "Câu này giải thích rủi ro di truyền làm nền cho giọng điệu thận trọng của đoạn văn về tương lai loài chim.",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "sb-p6-3",
    passageNumber: 1,
    paragraphId: "p6",
    original:
      "The species nevertheless remains critically endangered, and its long-term survival is far from guaranteed.",
    simpleEnglish:
      "Even so, the species is still critically endangered, and there is no guarantee it will survive in the long term.",
    vietnamese:
      "Tuy nhiên, loài này vẫn đang cực kỳ nguy cấp, và sự sống còn lâu dài của nó vẫn chưa được đảm bảo.",
    chunks: [
      {
        text: "The species nevertheless remains critically endangered,",
        meaningVi: "Tuy nhiên, loài này vẫn đang cực kỳ nguy cấp,",
      },
      {
        text: "and its long-term survival is far from guaranteed",
        meaningVi: "và sự sống còn lâu dài của nó vẫn chưa được đảm bảo",
      },
    ],
    grammarSkeleton:
      "Subject + adverb (nevertheless) + verb + complement, and + subject + is + far from + adjective.",
    readingFunction:
      "This sentence uses 'nevertheless' to qualify the positive recovery just described, keeping the tone cautious.",
    readingFunctionVi:
      "Câu này dùng 'nevertheless' để giới hạn lại ý tích cực vừa nêu, giữ giọng điệu thận trọng.",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "sb-p6-4",
    passageNumber: 1,
    paragraphId: "p6",
    original:
      "Conservationists remain cautiously optimistic, however, pointing to a series of record-breaking breeding seasons as evidence that the Kākāpō Recovery Programme is gradually pulling the species back from the brink of extinction.",
    simpleEnglish:
      "However, conservationists are still carefully hopeful, pointing to several record-breaking breeding seasons as proof that the Kākāpō Recovery Programme is slowly bringing the species back from the edge of extinction.",
    vietnamese:
      "Tuy nhiên, các nhà bảo tồn vẫn thận trọng lạc quan, viện dẫn hàng loạt mùa sinh sản phá kỷ lục như bằng chứng cho thấy Chương trình Phục hồi Kākāpō đang dần đưa loài này thoát khỏi bờ vực tuyệt chủng.",
    chunks: [
      {
        text: "Conservationists remain cautiously optimistic, however,",
        meaningVi: "Tuy nhiên, các nhà bảo tồn vẫn thận trọng lạc quan,",
      },
      {
        text: "pointing to a series of record-breaking breeding seasons as evidence",
        meaningVi: "viện dẫn hàng loạt mùa sinh sản phá kỷ lục như bằng chứng",
      },
      {
        text: "that the Kākāpō Recovery Programme is gradually pulling the species back from the brink of extinction",
        meaningVi: "rằng Chương trình Phục hồi Kākāpō đang dần đưa loài này thoát khỏi bờ vực tuyệt chủng",
      },
    ],
    grammarSkeleton:
      "Subject + verb + complement, however, + present participle clause (pointing to...) + as evidence + that-clause.",
    readingFunction:
      "This sentence balances the previous caution with evidence-based optimism, closing the paragraph's measured tone.",
    readingFunctionVi:
      "Câu này cân bằng lại sự thận trọng vừa nêu bằng sự lạc quan có bằng chứng, khép lại giọng điệu cân nhắc của đoạn văn.",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
  {
    id: "sb-p6-5",
    passageNumber: 1,
    paragraphId: "p6",
    original:
      "This cautious optimism is tempered by the fact that any single disease outbreak could still threaten the species.",
    simpleEnglish:
      "However, this careful optimism is limited by the fact that even one disease outbreak could still threaten the species.",
    vietnamese:
      "Tuy nhiên, sự lạc quan thận trọng này bị hạn chế bởi thực tế rằng chỉ một đợt bùng phát dịch bệnh cũng có thể đe dọa loài này.",
    chunks: [
      { text: "This cautious optimism is tempered", meaningVi: "Sự lạc quan thận trọng này bị hạn chế lại" },
      {
        text: "by the fact that any single disease outbreak",
        meaningVi: "bởi thực tế rằng chỉ một đợt bùng phát dịch bệnh",
      },
      { text: "could still threaten the species", meaningVi: "vẫn có thể đe dọa loài này" },
    ],
    grammarSkeleton: "Subject + passive verb (is tempered) + by + the fact that + noun clause.",
    readingFunction:
      "This final sentence closes the passage by naming the one remaining risk that could undo the recovery.",
    readingFunctionVi:
      "Câu cuối cùng khép lại bài đọc bằng cách nêu rủi ro còn lại có thể đảo ngược sự phục hồi.",
    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  },
];

// Question Language Help (V1) — Vietnamese-only meanings for whole-unit
// question-side prose. "Preserve meaning, do not add meaning": each
// entry translates exactly the source questionText/option string its
// target identifies, faithfully, without pulling in passage context,
// evidence wording, or anything that would narrow which candidate is
// correct.
//
// TABLE_COMPLETION is deliberately omitted — QuestionGroupRenderer's
// renderTableCompletionGroup never renders a question individually, pre-
// or post-submit, only the shared table structure — so it has no stable
// per-question target at all. DIAGRAM_LABELING is omitted too (its stems
// are already 2-word labels like "Face shape" — too trivial to need a
// translation affordance). Matching Information's own options
// ("Paragraph A") are excluded for the same no-real-content reason the
// matching-renderer fix left them undisplayed as prose — but its row
// statements (QUESTION_STEM) are covered below.
//
// SUMMARY_COMPLETION and FLOW_CHART_COMPLETION, by contrast, DO get
// QUESTION_STEM coverage (see questions 12-13 and 34-36 below) — the
// pre-submit view renders shared cloze prose via group.summary/group.table
// with no per-question target, but renderSummaryCompletionGroup and
// renderFlowChartCompletionGroup both also render `{submitted &&
// groupQuestions.map(renderCompletionQuestion)}`, and each of these
// questions carries its own complete, standalone questionText — a real,
// stable, learner-visible stem once submitted. This mirrors Urban Noise's
// Summary Completion coverage (questions 9-11), which the calibration
// pass's audit used to catch that Kakapo's own equivalent units had been
// wrongly excluded on the same "shared prose" reasoning that only applies
// pre-submit.
const kakapoQuestionLanguageHelp: QuestionLanguageHelpEntry[] = [
  // TRUE_FALSE_NOT_GIVEN (questions 1-6)
  {
    id: "qlh-kakapo-stem-1",
    target: { scope: "QUESTION_STEM", questionId: 1 },
    meaningVi: "Có những loài vẹt khác cũng không có khả năng bay như kākāpō.",
  },
  {
    id: "qlh-kakapo-stem-2",
    target: { scope: "QUESTION_STEM", questionId: 2 },
    meaningVi: "Kākāpō trưởng thành sinh sản mỗi năm.",
  },
  {
    id: "qlh-kakapo-stem-3",
    target: { scope: "QUESTION_STEM", questionId: 3 },
    meaningVi: "Kākāpō đực trưởng thành mang thức ăn về cho con cái đang ấp trứng.",
  },
  {
    id: "qlh-kakapo-stem-4",
    target: { scope: "QUESTION_STEM", questionId: 4 },
    meaningVi: "Kākāpō thường sống thành từng nhóm lớn.",
  },
  {
    id: "qlh-kakapo-stem-5",
    target: { scope: "QUESTION_STEM", questionId: 5 },
    meaningVi: "Kākāpō ăn cả thực vật lẫn động vật nhỏ.",
  },
  {
    id: "qlh-kakapo-stem-6",
    target: { scope: "QUESTION_STEM", questionId: 6 },
    meaningVi: "Kākāpō cái rời tổ vì chúng cần tìm kiếm thức ăn.",
  },

  // SENTENCE_COMPLETION (questions 7-8)
  {
    id: "qlh-kakapo-stem-7",
    target: { scope: "QUESTION_STEM", questionId: 7 },
    meaningVi: "chế độ ăn gồm có lá dương xỉ, nhiều bộ phận của cây và ____.",
  },
  {
    id: "qlh-kakapo-stem-8",
    target: { scope: "QUESTION_STEM", questionId: 8 },
    meaningVi: "tổ được tạo trong ____, nơi trứng được đẻ.",
  },

  // MULTIPLE_CHOICE (question 9) — stem + its own 4 options, one bundle pool
  {
    id: "qlh-kakapo-stem-9",
    target: { scope: "QUESTION_STEM", questionId: 9 },
    meaningVi: "Bài đọc nói gì về cách kākāpō di chuyển?",
  },
  {
    id: "qlh-kakapo-option-9-a",
    target: { scope: "ANSWER_OPTION", questionId: 9, optionKey: "A" },
    meaningVi: "Chúng có thể bay những quãng ngắn khi cần thiết.",
  },
  {
    id: "qlh-kakapo-option-9-b",
    target: { scope: "ANSWER_OPTION", questionId: 9, optionKey: "B" },
    meaningVi: "Chúng leo cây và có thể hạ xuống một cách có kiểm soát.",
  },
  {
    id: "qlh-kakapo-option-9-c",
    target: { scope: "ANSWER_OPTION", questionId: 9, optionKey: "C" },
    meaningVi: "Chúng chỉ sống trên mặt đất và hiếm khi leo trèo.",
  },
  {
    id: "qlh-kakapo-option-9-d",
    target: { scope: "ANSWER_OPTION", questionId: 9, optionKey: "D" },
    meaningVi: "Chúng di cư giữa các khu rừng khác nhau mỗi năm.",
  },

  // YES_NO_NOT_GIVEN (questions 10-11)
  {
    id: "qlh-kakapo-stem-10",
    target: { scope: "QUESTION_STEM", questionId: 10 },
    meaningVi:
      "Tác giả xem kākāpō là một phần quan trọng của di sản thiên nhiên New Zealand.",
  },
  {
    id: "qlh-kakapo-stem-11",
    target: { scope: "QUESTION_STEM", questionId: 11 },
    meaningVi: "Tác giả gợi ý rằng kākāpō đực chịu trách nhiệm cho chim non ăn.",
  },

  // SUMMARY_COMPLETION (questions 12-13) — pre-submit view renders shared
  // cloze prose (group.summary) with no per-question target, but the
  // post-submit review row renders each question's own standalone
  // questionText individually (renderCompletionQuestion) — a real, stable
  // stem once submitted. See the top-of-file comment for why this differs
  // from TABLE_COMPLETION, which has no such per-question fallback at all.
  {
    id: "qlh-kakapo-stem-12",
    target: { scope: "QUESTION_STEM", questionId: 12 },
    meaningVi:
      "Kākāpō là một loài vẹt lớn, có đôi cánh ngắn và một khuôn mặt nhợt, ____.",
  },
  {
    id: "qlh-kakapo-stem-13",
    target: { scope: "QUESTION_STEM", questionId: 13 },
    meaningVi: "Loài chim này có thể sống tới ____ năm.",
  },

  // MATCHING_HEADINGS — shared heading pool (group-level GROUP_OPTION)
  {
    id: "qlh-kakapo-heading-i",
    target: {
      scope: "GROUP_OPTION",
      groupId: "matching-headings-section",
      optionKey: "i",
    },
    meaningVi: "Hồ sơ về loài và đặc điểm ngoại hình",
  },
  {
    id: "qlh-kakapo-heading-ii",
    target: {
      scope: "GROUP_OPTION",
      groupId: "matching-headings-section",
      optionKey: "ii",
    },
    meaningVi: "Chế độ ăn và thói quen di chuyển",
  },
  {
    id: "qlh-kakapo-heading-iii",
    target: {
      scope: "GROUP_OPTION",
      groupId: "matching-headings-section",
      optionKey: "iii",
    },
    meaningVi: "Tập tính sinh sản và sự dễ tổn thương",
  },
  {
    id: "qlh-kakapo-heading-iv",
    target: {
      scope: "GROUP_OPTION",
      groupId: "matching-headings-section",
      optionKey: "iv",
    },
    meaningVi: "Tác động từ sự xuất hiện của con người",
  },
  {
    id: "qlh-kakapo-heading-v",
    target: {
      scope: "GROUP_OPTION",
      groupId: "matching-headings-section",
      optionKey: "v",
    },
    meaningVi: "Thất bại bảo tồn ban đầu",
  },
  {
    // The audit's own worked example: "Modern recovery efforts" ->
    // "Những nỗ lực phục hồi trong thời kỳ hiện đại." — preserves meaning,
    // adds nothing (no mention of kākāpō, funding, or any passage-specific
    // detail the heading itself doesn't already state).
    id: "qlh-kakapo-heading-vi",
    target: {
      scope: "GROUP_OPTION",
      groupId: "matching-headings-section",
      optionKey: "vi",
    },
    meaningVi: "Những nỗ lực phục hồi trong thời kỳ hiện đại.",
  },

  // MULTIPLE_SELECTION — shared option pool (group-level GROUP_OPTION)
  {
    id: "qlh-kakapo-ms-a",
    target: {
      scope: "GROUP_OPTION",
      groupId: "multiple-selection-section",
      optionKey: "A",
    },
    meaningVi: "Kākāpō không có khả năng bay.",
  },
  {
    id: "qlh-kakapo-ms-b",
    target: {
      scope: "GROUP_OPTION",
      groupId: "multiple-selection-section",
      optionKey: "B",
    },
    meaningVi: "Kākāpō đực giúp con cái cho chim non ăn.",
  },
  {
    id: "qlh-kakapo-ms-c",
    target: {
      scope: "GROUP_OPTION",
      groupId: "multiple-selection-section",
      optionKey: "C",
    },
    meaningVi: "Kākāpō chỉ sinh sản khi thức ăn dồi dào.",
  },
  {
    id: "qlh-kakapo-ms-d",
    target: {
      scope: "GROUP_OPTION",
      groupId: "multiple-selection-section",
      optionKey: "D",
    },
    meaningVi: "Các loài săn mồi du nhập góp phần khiến số lượng chúng suy giảm.",
  },
  {
    id: "qlh-kakapo-ms-e",
    target: {
      scope: "GROUP_OPTION",
      groupId: "multiple-selection-section",
      optionKey: "E",
    },
    meaningVi: "Kākāpō sống chủ yếu ở các công viên đô thị lớn.",
  },
  {
    id: "qlh-kakapo-ms-f",
    target: {
      scope: "GROUP_OPTION",
      groupId: "multiple-selection-section",
      optionKey: "F",
    },
    meaningVi: "Công tác bảo tồn bao gồm việc quản lý chuyên sâu.",
  },

  // MATCHING_INFORMATION — row statements only (QUESTION_STEM); its own
  // "Paragraph A/B/C" options carry no translatable content.
  {
    id: "qlh-kakapo-stem-20",
    target: { scope: "QUESTION_STEM", questionId: 20 },
    meaningVi: "một nhận định rằng kākāpō có đặc điểm ngoại hình khác thường",
  },
  {
    id: "qlh-kakapo-stem-21",
    target: { scope: "QUESTION_STEM", questionId: 21 },
    meaningVi: "thông tin về cách kākāpō di chuyển giữa cây và mặt đất",
  },
  {
    id: "qlh-kakapo-stem-22",
    target: { scope: "QUESTION_STEM", questionId: 22 },
    meaningVi: "một lý do khiến trứng và chim non gặp nguy hiểm",
  },

  // MATCHING_FEATURES — row statements (QUESTION_STEM) + shared feature
  // pool (GROUP_OPTION), now that the renderer-integrity fix actually
  // displays the feature labels.
  {
    id: "qlh-kakapo-stem-26",
    target: { scope: "QUESTION_STEM", questionId: 26 },
    meaningVi: "ấp trứng và cho chim non ăn",
  },
  {
    id: "qlh-kakapo-stem-27",
    target: { scope: "QUESTION_STEM", questionId: 27 },
    meaningVi: "không tham gia vào việc ấp trứng hay nuôi chim non",
  },
  {
    id: "qlh-kakapo-stem-28",
    target: { scope: "QUESTION_STEM", questionId: 28 },
    meaningVi: "trở nên dễ bị tổn thương khi con cái đi tìm thức ăn",
  },
  {
    id: "qlh-kakapo-feature-a",
    target: {
      scope: "GROUP_OPTION",
      groupId: "matching-features-section",
      optionKey: "A",
    },
    meaningVi: "Kākāpō đực",
  },
  {
    id: "qlh-kakapo-feature-b",
    target: {
      scope: "GROUP_OPTION",
      groupId: "matching-features-section",
      optionKey: "B",
    },
    meaningVi: "Kākāpō cái",
  },
  {
    id: "qlh-kakapo-feature-c",
    target: {
      scope: "GROUP_OPTION",
      groupId: "matching-features-section",
      optionKey: "C",
    },
    meaningVi: "Trứng và chim non",
  },

  // MATCHING_SENTENCE_ENDINGS — row beginnings (QUESTION_STEM) + shared
  // ending pool (GROUP_OPTION), now that the renderer-integrity fix
  // actually displays the ending prose.
  {
    id: "qlh-kakapo-stem-29",
    target: { scope: "QUESTION_STEM", questionId: 29 },
    meaningVi: "Kākāpō được xem là khác thường vì chúng",
  },
  {
    id: "qlh-kakapo-stem-30",
    target: { scope: "QUESTION_STEM", questionId: 30 },
    meaningVi: "Kākāpō chỉ sinh sản vào những năm mà",
  },
  {
    id: "qlh-kakapo-stem-31",
    target: { scope: "QUESTION_STEM", questionId: 31 },
    meaningVi: "Trứng và chim non dễ bị tổn thương vì",
  },
  {
    // The audit's own SAFE worked example.
    id: "qlh-kakapo-ending-a",
    target: {
      scope: "GROUP_OPTION",
      groupId: "matching-sentence-endings-section",
      optionKey: "A",
    },
    meaningVi: "không có khả năng bay.",
  },
  {
    id: "qlh-kakapo-ending-b",
    target: {
      scope: "GROUP_OPTION",
      groupId: "matching-sentence-endings-section",
      optionKey: "B",
    },
    meaningVi: "thức ăn dồi dào.",
  },
  {
    id: "qlh-kakapo-ending-c",
    target: {
      scope: "GROUP_OPTION",
      groupId: "matching-sentence-endings-section",
      optionKey: "C",
    },
    meaningVi: "con cái phải rời tổ để tìm thức ăn.",
  },
  {
    id: "qlh-kakapo-ending-d",
    target: {
      scope: "GROUP_OPTION",
      groupId: "matching-sentence-endings-section",
      optionKey: "D",
    },
    meaningVi: "chúng di cư đến những vùng ấm hơn.",
  },
  {
    id: "qlh-kakapo-ending-e",
    target: {
      scope: "GROUP_OPTION",
      groupId: "matching-sentence-endings-section",
      optionKey: "E",
    },
    meaningVi: "con đực cho chim non ăn.",
  },
  {
    id: "qlh-kakapo-ending-f",
    target: {
      scope: "GROUP_OPTION",
      groupId: "matching-sentence-endings-section",
      optionKey: "F",
    },
    meaningVi: "chúng sống chủ yếu ở công viên đô thị.",
  },

  // SHORT_ANSWER (questions 32-33)
  {
    id: "qlh-kakapo-stem-32",
    target: { scope: "QUESTION_STEM", questionId: 32 },
    meaningVi: "Kākāpō là loại chim gì?",
  },
  {
    id: "qlh-kakapo-stem-33",
    target: { scope: "QUESTION_STEM", questionId: 33 },
    meaningVi: "Kākāpō cái rời tổ để tìm kiếm điều gì?",
  },

  // FLOW_CHART_COMPLETION (questions 34-36) — same post-submit-only
  // per-question fallback as SUMMARY_COMPLETION above (questions 12-13);
  // see the top-of-file comment.
  {
    id: "qlh-kakapo-stem-34",
    target: { scope: "QUESTION_STEM", questionId: 34 },
    meaningVi: "Kākāpō kiếm ăn trên ____.",
  },
  {
    id: "qlh-kakapo-stem-35",
    target: { scope: "QUESTION_STEM", questionId: 35 },
    meaningVi: "Chúng leo cao lên ____.",
  },
  {
    id: "qlh-kakapo-stem-36",
    target: { scope: "QUESTION_STEM", questionId: 36 },
    meaningVi: "Chúng thực hiện một cú ____ có kiểm soát xuống mặt đất.",
  },
];

export const kakapoReadingDemo = {
  testId: "kakapo-demo",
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
      label: "1",
      text: "The kākāpō is a nocturnal, flightless parrot that is critically endangered and one of New Zealand's unique treasures. The kākāpō, also known as the owl parrot, is a large, forest-dwelling bird, with a pale owl-like face. Up to 64 cm in length, it has predominantly yellow-green feathers, forward-facing eyes, a large grey beak, large blue feet, and relatively short wings and tail. It is the world's only flightless parrot, and is also possibly one of the world's longest-living birds, with a reported lifespan of up to 100 years.",
    },
    {
      id: "p2",
      label: "2",
      text: "Kākāpō are solitary birds and tend to occupy the same home range for many years. They forage on the ground and climb high into trees. They often leap from trees and flap their wings, but at best manage a controlled descent to the ground. They are entirely vegetarian, with their diet including the leaves, roots and bark of trees as well as bulbs, and fern fronds.",
    },
    {
      id: "p3",
      label: "3",
      text: "Kākāpō breed in summer and autumn, but only in years when food is plentiful. Males play no part in incubation or chick-rearing - females alone incubate eggs and feed the chicks. The 1-4 eggs are laid in soil, which is repeatedly turned over before and during incubation. The female kākāpō has to spend long periods away from the nest searching for food, which leaves the unattended eggs and chicks particularly vulnerable to predators.",
    },
    {
      id: "p4",
      label: "4",
      text: "Before humans arrived in New Zealand, the kākāpō had no natural land predators and could safely nest on the ground. This changed when Polynesian settlers introduced the kiore, a small Pacific rat, roughly seven hundred years ago. European settlers later introduced stoats, cats and other mammalian predators, which hunted kākāpō and their eggs with devastating speed. Widespread forest clearance for farming further destroyed the kākāpō's natural habitat, while these introduced species competed with the birds for food. Because the species is flightless, ground-nesting and slow to reproduce, it had almost no defence against these new threats. Kākāpō numbers collapsed from an estimated population in the hundreds of thousands to just a few dozen individuals by the mid-1990s.",
    },
    {
      id: "p5",
      label: "5",
      text: "In 1995, New Zealand's Department of Conservation launched the Kākāpō Recovery Programme to save the species from extinction. Conservationists relocated every known surviving bird to predator-free offshore islands, including Whenua Hou and Anchor Island, where introduced predators have been eliminated. Each kākāpō is individually named and fitted with a small radio transmitter so that rangers can monitor its health, movements and breeding activity around the clock. During breeding seasons, supplementary feeding stations are used to raise female body condition, which has been shown to significantly increase the number of eggs laid and chicks successfully raised.",
    },
    {
      id: "p6",
      label: "6",
      text: "Thanks to decades of intensive management, the kākāpō population has slowly recovered from a low of around fifty birds to more than two hundred and fifty today. The species nevertheless remains critically endangered, and its long-term survival is far from guaranteed. Because the entire population descends from such a small number of survivors, genetic diversity is extremely limited, which reduces fertility and makes the birds more vulnerable to disease. Conservationists remain cautiously optimistic, however, pointing to a series of record-breaking breeding seasons as evidence that the Kākāpō Recovery Programme is gradually pulling the species back from the brink of extinction. This cautious optimism is tempered by the fact that any single disease outbreak could still threaten the species.",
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
      instruction: "Complete the sentences below.",
      answerLimit: { mode: "WORDS_ONLY", maxWords: 2 },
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
  instruction: "Complete the summary below.",
  answerLimit: { mode: "WORDS_AND_OR_NUMBER", maxWords: 1, maxNumbers: 1 },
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
  instruction: "Complete the table below.",
  answerLimit: { mode: "WORDS_AND_OR_NUMBER", maxWords: 2, maxNumbers: 1 },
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
  instruction: "Answer the questions below.",
  answerLimit: { mode: "WORDS_ONLY", maxWords: 2 },
  questionIds: [32, 33],
  targetId: "short-answer-section",
  shouldHighlightSingleQuestion: true,
},


{
  id: "flow-chart-completion-section",
  title: "Questions 34-36",
  questionType: "FLOW_CHART_COMPLETION",
  rendererType: "TEXT_INPUT",
  instruction: "Complete the flow-chart below.",
  answerLimit: { mode: "WORDS_ONLY", maxWords: 1 },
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
  instruction: "Label the diagram below.",
  answerLimit: { mode: "WORDS_ONLY", maxWords: 1 },
  questionIds: [37, 38, 39],
  targetId: "diagram-labeling-section",
  shouldHighlightSingleQuestion: true,
  items: [
    { questionId: 37, label: "Face shape" },
    { questionId: 38, label: "Beak colour" },
    { questionId: 39, label: "Feet colour" },
  ],
},

  ],

  questionLanguageHelp: kakapoQuestionLanguageHelp,

  study: {
    lexicon: kakapoLexicon,
    passageMaps: kakapoPassageMaps,
    sentenceBreakdowns: kakapoSentenceBreakdowns,
  },
} satisfies ReadingLesson & { study: ReadingStudyData };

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