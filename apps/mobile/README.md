# IELTS Water — mobile app

Expo (SDK 57) + expo-router. Same account, same API and same data as the
website: the app signs in with the website's session cookie and reads every
number (streak, progress, tutor history) from `/api/v1`.

It is a standalone package, not an npm workspace (the root `workspaces` list
only `apps/web` and `apps/api`), so its React Native dependencies never touch
the web build or CI.

## Run it

```bash
cd apps/mobile
npm install
npx expo start          # scan the QR code with Expo Go (Android / iOS)
npx expo start --web    # or open it in a browser
```

The API must be running (`apps/api`, port 3001). A phone on the same Wi-Fi
finds it by itself; anywhere else, set `EXPO_PUBLIC_API_URL` in `.env` — see
`.env.example`.

## Checks

```bash
npm run typecheck
npm run lint
npm run verify:paged-list
npm run verify:learner     # entry-test gate and flow, goal form, plan links, Premium and AI-cap rules (MOB-19)
```

## Screens

- `(auth)` — sign in, sign up, the emailed 6-digit code (ACC-09), forgot password
- `(tabs)` — Home (streak, this week's plan), Practice, Vocabulary, Progress (weekly plan, band progress, AI Coach), Account (plan, goal)
- `placement` — the entry test (MOB-19): goal, a timed Reading part, a Listening part played once, the result. Mandatory once for a learner: the root layout sends a learner who still owes it here from every screen except settings and sign-in; also the goal editor (`?goal=1`) and the retake (`?retake=1`)
- `premium` — what Premium costs and adds; pays through payOS in the phone's browser and waits for the server to confirm
- `tutor` — the IELTS AI Tutor chat, opened from the owl button
