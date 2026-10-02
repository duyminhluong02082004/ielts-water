# VOC-04 — web sync (V5-08)

**Delivered 02/10/2026 by @itsmire** on the product owner's explicit instruction. This is the client-side half of `VOC-04`. The server half is `voc-04-server-contract-v5-05.md`. The work was needed by `VOC-11`: the server can only suggest words or credit their use once it knows which words the learner has. The client half is normally @duyminhluong02082004's lane, but no branch of theirs was working on it.

## 1. The shape: compare, don't intercept

The existing vocabulary code is unchanged. It still writes to localStorage exactly as `VOC-08`/`VOC-10` designed, and sync never hooks its write paths. Sync lives in `apps/web/src/lib/vocabulary/sync/vocabularySync.ts`. It works by comparing three things for each word:

- the word in this browser now;
- the word on the account now;
- the **baseline**: what both looked like at the last sync.

The baseline is a small fingerprint per word: `reviewCount`, `status`, `isFavorite`. It is kept per account under `ielts-water:vocabulary:sync:<userId>`. Comparing against it tells sync which side moved since the last sync, and only that side is copied to the other.

| Situation | Action |
|---|---|
| Word only in this browser | `POST /vocabulary` with `clientItemId` = the local id, `savedAt`, `initialReviewState`, and a payload of `translation`/`contextSentence`/`lessonTitle` (§3 of the server contract) |
| Word only on the account | Brought down under the **same id**. A Teacher Lexicon word whose entry ships with the app displays in full. Any other word displays from its snapshot (new source kinds `account`/`mistake`, with `VocabularyProvenance.snapshot`). |
| Reviewed here since the last sync | The local V2 review logs since then are sent as reviews, carrying the schedule shown here now. Production credits are skipped, because they were sent when they happened. |
| Reviewed on the account since the last sync | The account's schedule and counts replace the ones here. |
| Status or favourite changed | Follows whichever side changed. |
| Deleted on one side (word in the baseline) | Deleted on the other. |
| Same `clientItemId` on both sides, but no baseline (sync state lost) | Re-mapped and reconciled from the account's state. |

Folders and collections stay in this browser only. Notes are not synced yet: a manual selection keeps its note on the selection record, not on the saved item.

## 2. When it runs

`<VocabularySync />` in the root layout renders nothing. It syncs on sign-in, when the tab becomes visible again, and every 5 minutes while the tab is visible.

The Writing and Speaking vocabulary panels also sync before reading `targets`/`usage`, so a word saved a moment ago is included.

Concurrency is handled at two levels:

- In one tab, concurrent calls share a single run.
- Across tabs, `navigator.locks` lets only one tab sync at a time.

## 3. A shared browser

A word in a different account's sync state is never pushed to the account that is signed in now. If account A synced its words in this browser and account B then signs in, B's account does not receive A's words.

## 4. Verified

The check ran in a real browser with two browser contexts as two devices, using throwaway `@example.test` accounts that were deleted afterwards. Each step behaved as expected:

- **Push:** browser-only words were pushed with their history.
- **Import on device B:** a Teacher Lexicon word showed in full, and a snapshot word displayed correctly.
- **Favourites:** a favourite set on B reached A.
- **Deletes:** a delete on A reached B.
- **Review replay:** two offline reviews were sent once, and a second sync sent nothing.
- **Remote reviews:** a review made on another device came down.
- **Production credit:** counted once. A repeat attempt got a 409, a resync did not double-count it, and device B saw the new count.
- **Shared browser:** the second account received nothing.
- **Mobile:** no horizontal scroll at 390px.
