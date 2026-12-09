/**
 * TUT-02 — turning a tutor's weekly availability (local times in their own
 * time zone) into real instants a learner can book.
 */

export type WeeklySlot = { weekday: number; startMinute: number; durationMinutes: number };
export type Slot = { startsAt: Date; endsAt: Date };

/** The UTC offset of `timeZone` at `instant`, in minutes (Asia/Ho_Chi_Minh → 420). */
export function offsetMinutes(timeZone: string, instant: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(instant);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const asUtc = Date.UTC(value("year"), value("month") - 1, value("day"), value("hour"), value("minute"));
  return Math.round((asUtc - Math.floor(instant.getTime() / 60_000) * 60_000) / 60_000);
}

/** The instant at which the wall clock in `timeZone` reads that date and minute. */
export function zonedToUtc(year: number, month: number, day: number, minuteOfDay: number, timeZone: string): Date {
  const guess = Date.UTC(year, month - 1, day, 0, minuteOfDay);
  const first = guess - offsetMinutes(timeZone, new Date(guess)) * 60_000;
  // One correction covers a daylight-saving change between the guess and the answer.
  return new Date(guess - offsetMinutes(timeZone, new Date(first)) * 60_000);
}

/** Local calendar date (and Monday-based weekday) of `instant` in `timeZone`. */
export function localDate(instant: Date, timeZone: string): { year: number; month: number; day: number; weekday: number } {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" }).formatToParts(instant);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const weekday = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday"));
  return { year: Number(get("year")), month: Number(get("month")), day: Number(get("day")), weekday };
}

/**
 * Every slot in the next `days` days, starting no sooner than `minLeadMinutes`
 * from now, minus the ones in `taken` (start times of live bookings) and every
 * slot on a local day in `daysOff` (TUT-05). Sorted.
 */
export function upcomingSlots(input: { weekly: WeeklySlot[]; timeZone: string; now: Date; days: number; minLeadMinutes: number; taken: Date[]; daysOff?: string[] }): Slot[] {
  const taken = new Set(input.taken.map((date) => date.getTime()));
  const daysOff = new Set(input.daysOff ?? []);
  const earliest = input.now.getTime() + input.minLeadMinutes * 60_000;
  const slots: Slot[] = [];
  for (let offset = 0; offset <= input.days; offset += 1) {
    const day = localDate(new Date(input.now.getTime() + offset * 86_400_000), input.timeZone);
    // TUT-05: a day off (local calendar date, YYYY-MM-DD) has no slots at all.
    if (daysOff.has(`${String(day.year).padStart(4, "0")}-${String(day.month).padStart(2, "0")}-${String(day.day).padStart(2, "0")}`)) continue;
    for (const weekly of input.weekly) {
      if (weekly.weekday !== day.weekday) continue;
      const startsAt = zonedToUtc(day.year, day.month, day.day, weekly.startMinute, input.timeZone);
      if (startsAt.getTime() < earliest || startsAt.getTime() > input.now.getTime() + input.days * 86_400_000) continue;
      if (taken.has(startsAt.getTime())) continue;
      slots.push({ startsAt, endsAt: new Date(startsAt.getTime() + weekly.durationMinutes * 60_000) });
    }
  }
  const unique = new Map(slots.map((slot) => [slot.startsAt.getTime(), slot]));
  return [...unique.values()].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}

/** Weekly slots must not overlap each other on the same day. */
export function overlapping(weekly: WeeklySlot[]): boolean {
  const byDay = new Map<number, WeeklySlot[]>();
  for (const slot of weekly) byDay.set(slot.weekday, [...(byDay.get(slot.weekday) ?? []), slot]);
  for (const slots of byDay.values()) {
    const sorted = [...slots].sort((a, b) => a.startMinute - b.startMinute);
    for (let index = 1; index < sorted.length; index += 1) {
      if (sorted[index].startMinute < sorted[index - 1].startMinute + sorted[index - 1].durationMinutes) return true;
    }
  }
  return false;
}
