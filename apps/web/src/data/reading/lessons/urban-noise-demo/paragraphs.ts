import type { ReadingParagraph } from "../../../../types/reading.types";

// `label` ("1", "2", ...) is the paragraph's exam-facing display identity —
// apps/web/src/components/reading-exam/PassagePanel.tsx renders it via
// formatParagraphLabel, right above the paragraph text, so anything more
// descriptive here would hand away the Matching Headings answers while the
// learner is still answering. The descriptive main-idea titles instead live
// in passageMaps.ts, which is Study-Mode-only and never rendered by
// PassagePanel.
export const urbanNoiseParagraphs: ReadingParagraph[] = [
  {
    id: "noise-p1",
    label: "1",
    text:
      "Modern cities have grown considerably louder over the past few decades, as traffic, construction, and dense populations combine to create a near-constant backdrop of sound. In some neighbourhoods, average sound levels now remain close to the threshold above which sustained exposure is considered harmful, even well outside of rush hour. For many residents, this urban noise is treated as little more than a mild nuisance, something to tolerate rather than a serious problem. Complaints about it are frequently dismissed as a matter of personal sensitivity rather than a legitimate public concern. Increasingly, however, psychologists and public health researchers argue that chronic noise exposure affects both the body and the mind in ways that deserve far more attention than they currently receive. The effects, they suggest, reach well beyond simple irritation.",
    quickMapVi:
      "Đoạn mở đầu nêu vấn đề tiếng ồn đô thị đang bị xem nhẹ dù ngày càng nghiêm trọng.",
  },
  {
    id: "noise-p2",
    label: "2",
    text:
      "When the body is exposed to noise, it responds much as it would to any other source of stress. The brain triggers the release of hormones such as cortisol, while heart rate and blood pressure rise sharply. A brief, one-off sound causes only a temporary reaction, but chronic exposure to traffic or construction noise keeps this stress response switched on for far longer than the body was designed to manage. Over months and years, researchers have linked this prolonged strain to a higher risk of cardiovascular problems, including high blood pressure and heart disease. Crucially, this physiological reaction does not require someone to be fully awake or consciously irritated; studies show that traffic noise can raise stress hormone levels and disturb the natural rhythm of sleep even in people who do not wake up or later remember being disturbed. Laboratory studies have gone further, recording measurable spikes in heart rate during sleep in response to individual noise events lasting only a few seconds, suggesting that the body continues monitoring its acoustic environment throughout the night regardless of conscious awareness.",
    quickMapVi:
      "Đoạn này giải thích cơ chế cơ thể phản ứng với tiếng ồn bằng hormone căng thẳng và nguy cơ tim mạch.",
  },
  {
    id: "noise-p3",
    label: "3",
    text:
      "Beyond its physical toll, noise also competes for mental resources that would otherwise go toward thinking and concentration. Processing unwanted sound increases cognitive load, leaving less attention available for tasks such as reading or problem-solving. This burden appears to fall most heavily on tasks that rely on working memory rather than on routine, well-practised skills, which may explain why the effect is not felt evenly across all types of mental work. This effect is not merely theoretical: several studies of schoolchildren attending schools near busy roads or airports have found measurably weaker reading scores and slower memory recall compared with children at quieter schools, even after accounting for differences in family income and school resources. For adults, chronically noisy workplaces have similarly been associated with more errors on tasks that demand sustained concentration, suggesting that the cognitive costs of noise persist well into later life. One review of office environments similarly found that open-plan spaces with high background noise levels were linked to lower self-reported productivity, even among employees who described themselves as unbothered by the noise around them.",
    quickMapVi:
      "Đoạn này nói về ảnh hưởng của tiếng ồn đến khả năng tập trung và trí nhớ, đặc biệt ở trẻ em.",
  },
  {
    id: "noise-p4",
    label: "4",
    text:
      "Many city dwellers insist that they have simply become used to the noise around them, no longer noticing traffic or construction once they have lived with it for long enough. This process, known as habituation, is real: conscious awareness of background noise does fade with repeated exposure. However, research suggests that this adaptation is only partial. Even when people report feeling unaffected, measurements of their heart rate, blood pressure, and stress hormones often show that the body continues to react to noise much as it did before habituation set in. In other words, the mind may stop paying attention long before the body stops paying a price, leaving a hidden physiological cost that standard self-reported comfort surveys fail to capture. This gap between subjective comfort and physiological strain carries a significant implication for public policy: surveys that simply ask residents whether noise bothers them are likely to understate the true scale of the problem.",
    quickMapVi:
      "Đoạn này phân biệt giữa việc quen với tiếng ồn về mặt ý thức và phản ứng sinh lý thực sự của cơ thể.",
  },
  {
    id: "noise-p5",
    label: "5",
    text:
      "Given this evidence, a growing number of urban planners and public health bodies now argue that noise should be regulated with the same seriousness as air pollution, rather than dismissed as an unavoidable feature of city life. Proposed measures include planting green buffer zones of trees and shrubs along busy roads, restricting construction work to fixed hours, and requiring better sound insulation in new residential buildings. Retrofitting older buildings with adequate insulation is generally far more expensive than including it in new construction. As a result, residents in older, cheaper housing near main roads, often those most exposed to chronic noise, may be among the last to benefit from these measures. Whether such measures are widely adopted may depend on how successfully researchers can convince city governments that urban noise is not simply an inconvenience, but a genuine and measurable threat to long-term public health.",
    quickMapVi:
      "Đoạn cuối đề xuất các giải pháp quy hoạch đô thị và kêu gọi coi tiếng ồn là vấn đề sức khỏe cộng đồng.",
  },
];
