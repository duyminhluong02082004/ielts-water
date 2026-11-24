/**
 * The API pages every collection by cursor (PLAT-02 §4.1: default 25 items,
 * at most 100). A catalogue a learner browses whole — Writing prompts,
 * Listening tests, Speaking topics — must therefore follow `nextCursor`, or it
 * silently stops at the first page. This follows the cursor until the API says
 * there is no more, with an upper bound on pages so a misbehaving server can
 * never loop forever.
 */

export const LIST_PAGE_SIZE = 100;
export const MAX_LIST_PAGES = 50;

type PageData<T> = { items: T[]; nextCursor: string | null };

export async function collectAllPages<T, F extends { ok: false }>(
  fetchPage: (cursor: string | null) => Promise<{ ok: true; data: PageData<T> } | F>,
  maxPages: number = MAX_LIST_PAGES,
): Promise<{ ok: true; data: PageData<T> } | F> {
  const items: T[] = [];
  let cursor: string | null = null;

  for (let page = 0; page < maxPages; page += 1) {
    const result: { ok: true; data: PageData<T> } | F = await fetchPage(cursor);
    if (!result.ok) return result;

    items.push(...result.data.items);
    cursor = result.data.nextCursor;
    if (!cursor) return { ok: true, data: { items, nextCursor: null } };
  }

  // Page bound reached: hand back what was read and the cursor still open.
  return { ok: true, data: { items, nextCursor: cursor } };
}
