/**
 * The API pages every collection by cursor (default 25 items, at most 100). A
 * catalogue the learner browses whole must follow `nextCursor`, or it stops
 * silently at the first page. Follows it until the API says there is no more,
 * bounded so a misbehaving server cannot loop forever.
 *
 * Imports nothing: the result type below is structurally ApiResult (./api), so
 * a plain Node script can check this file without React Native or Expo.
 */
export const LIST_PAGE_SIZE = 100;
export const MAX_LIST_PAGES = 50;

type PageData<T> = { items: T[]; nextCursor: string | null };
type PageResult<T, F> = { ok: true; data: PageData<T>; status: number } | { ok: false; failure: F };

export async function collectAllPages<T, F>(
  fetchPage: (cursor: string | null) => Promise<PageResult<T, F>>,
  maxPages: number = MAX_LIST_PAGES,
): Promise<PageResult<T, F>> {
  const items: T[] = [];
  let cursor: string | null = null;
  let status = 200;

  for (let page = 0; page < maxPages; page += 1) {
    const result: PageResult<T, F> = await fetchPage(cursor);
    if (!result.ok) return result;

    status = result.status;
    items.push(...result.data.items);
    cursor = result.data.nextCursor;
    if (!cursor) break;
  }

  return { ok: true, status, data: { items, nextCursor: cursor } };
}

export const pageQuery = (cursor: string | null) => `limit=${LIST_PAGE_SIZE}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
