import type { ApiResult } from "./api";

/**
 * The API pages every collection by cursor (default 25 items, at most 100). A
 * catalogue the learner browses whole must follow `nextCursor`, or it stops
 * silently at the first page. Follows it until the API says there is no more,
 * bounded so a misbehaving server cannot loop forever.
 */
export const LIST_PAGE_SIZE = 100;
export const MAX_LIST_PAGES = 50;

type PageData<T> = { items: T[]; nextCursor: string | null };

export async function collectAllPages<T>(
  fetchPage: (cursor: string | null) => Promise<ApiResult<PageData<T>>>,
  maxPages: number = MAX_LIST_PAGES,
): Promise<ApiResult<PageData<T>>> {
  const items: T[] = [];
  let cursor: string | null = null;
  let last: ApiResult<PageData<T>> | null = null;

  for (let page = 0; page < maxPages; page += 1) {
    const result: ApiResult<PageData<T>> = await fetchPage(cursor);
    if (!result.ok) return result;

    last = result;
    items.push(...result.data.items);
    cursor = result.data.nextCursor;
    if (!cursor) break;
  }

  return { ok: true, status: last?.ok ? last.status : 200, data: { items, nextCursor: cursor } };
}

export const pageQuery = (cursor: string | null) => `limit=${LIST_PAGE_SIZE}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
