/**
 * The learner endpoints take the browser's IANA time zone as `?tz=`. A zone this server's runtime does not know
 * answers 400; asking once more in "UTC" gives the learner their data (day boundaries are off by a few hours at
 * worst) instead of an error card.
 */
export async function fetchWithTimeZone(url: (timeZone: string) => string, timeZone: string): Promise<Response> {
  const first = await fetch(url(timeZone), { credentials: "include" });
  if (first.status !== 400 || timeZone === "UTC") return first;
  return fetch(url("UTC"), { credentials: "include" });
}
