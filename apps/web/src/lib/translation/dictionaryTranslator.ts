import type { LexiconEntry } from "../../types/readingStudy.types";
import { getAllReadingLessons } from "../../data/reading/reading-lessons";

// Common IELTS Built-in Dictionary fallback for instant offline lookup
const COMMON_IELTS_DICTIONARY: Record<string, string> = {
  // Common reading terms
  "critically endangered": "nguy cơ tuyệt chủng cực kỳ cao",
  "endangered": "nguy cơ tuyệt chủng",
  "predators": "kẻ săn mồi / động vật ăn thịt",
  "vulnerable": "dễ bị tổn thương / có nguy cơ bị tấn công",
  "vulnerable to predators": "dễ bị tổn thương trước những kẻ săn mồi",
  "habitat loss": "mất môi trường sống",
  "extinction": "sự tuyệt chủng",
  "conservation": "bảo tồn thiên nhiên",
  "biodiversity": "đa dạng sinh học",
  "urban farming": "nông nghiệp đô thị",
  "vertical farming": "nông nghiệp theo chiều thẳng đứng",
  "sustainable": "bền vững",
  "pesticides": "thuốc trừ sâu",
  "yield": "năng suất / sản lượng",
  "infrastructure": "cơ sở hạ tầng",
  "urban noise": "tiếng ồn đô thị",
  "decibels": "đơn vị âm thanh (đề-xi-ben)",
  "auditory": "thuộc về thính giác",
  "acoustic": "thuộc âm thanh",
  "mitigate": "giảm thiểu / làm dịu bớt",
  "implement": "thực thi / triển khai",
  "consequence": "hậu quả / hệ quả",
  "substantial": "đáng kể / lớn",
  "significant": "quan trọng / có ý nghĩa",
  "inevitable": "không thể tránh khỏi",
  "predominantly": "chủ yếu / phần lớn",
  "deteriorate": "mục nát / suy giảm",
  "fluctuate": "dao động / biến động",
  "accumulate": "tích lũy / gom lại",
  "contribute": "góp phần / đóng góp",
  "encounter": "chạm trán / bắt gặp",
  "eliminate": "loại bỏ / triệt tiêu",
  "perceive": "nhận thức / nhìn nhận",
  "advocate": "ủng hộ / biện hộ",
  "allocate": "phân bổ / cấp phát",
  "enhance": "nâng cao / cải thiện",
};

export async function lookupOrTranslateEnglishText(
  rawText: string,
  lessonLexicon?: LexiconEntry[]
): Promise<string> {
  const text = rawText.trim().toLowerCase();
  if (!text) return "";

  // 1. Check lesson lexicon entries first
  if (lessonLexicon && Array.isArray(lessonLexicon)) {
    const match = lessonLexicon.find(
      (entry) =>
        entry.text.toLowerCase() === text ||
        text.includes(entry.text.toLowerCase())
    );
    if (match && match.meaningVi) {
      return match.meaningVi;
    }
  }

  // 2. Check all registered lessons lexicon in project
  const lessons = getAllReadingLessons();
  for (const bundle of lessons) {
    const studyLexicon = bundle.lesson.study?.lexicon;
    if (studyLexicon && Array.isArray(studyLexicon)) {
      const match = studyLexicon.find(
        (entry) => entry.text.toLowerCase() === text
      );
      if (match && match.meaningVi) {
        return match.meaningVi;
      }
    }
  }

  // 3. Check common IELTS dictionary lookup
  if (COMMON_IELTS_DICTIONARY[text]) {
    return COMMON_IELTS_DICTIONARY[text];
  }

  // Partial match in common IELTS dictionary
  for (const [key, meaning] of Object.entries(COMMON_IELTS_DICTIONARY)) {
    if (text.includes(key) || key.includes(text)) {
      return meaning;
    }
  }

  // 4. Online Translation API fallback (MyMemory API - free, public, no key needed)
  try {
    const response = await fetch(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
        rawText
      )}&langpair=en|vi`
    );
    if (response.ok) {
      const data = await response.json();
      const translation = data?.responseData?.translatedText;
      if (translation && typeof translation === "string" && translation.trim()) {
        // Clean HTML entities if any
        return translation
          .replace(/&#39;/g, "'")
          .replace(/&quot;/g, '"')
          .trim();
      }
    }
  } catch (err) {
    console.warn("[dictionaryTranslator] Translation API fetch failed:", err);
  }

  return "";
}
