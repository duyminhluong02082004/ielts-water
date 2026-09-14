const MS_PER_DAY = 24 * 60 * 60 * 1000;

// RD-21C: one shared relative/absolute date formatter for "Last vocabulary
// activity" (lesson cards) and "Recently Saved" rows — a single small
// helper rather than each surface writing its own date math.
export function formatVocabularyActivityDate(
  iso: string,
  now: Date = new Date(),
): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";

  const diffDays = Math.floor((now.getTime() - ms) / MS_PER_DAY);

  if (diffDays <= 0) return "Hôm nay";
  if (diffDays === 1) return "Hôm qua";
  if (diffDays < 7) return `${diffDays} ngày trước`;

  return new Intl.DateTimeFormat("vi-VN", {
    day: "numeric",
    month: "short",
  }).format(ms);
}
