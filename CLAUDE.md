# Monyuny — Rules for AI Sessions

First, read `BRIEF.md` and your assigned row in `TASKS.md`
(Beksultan should also read `notes/TASKS_Beksultan*.md`:
personal notes; the `notes/` directory is excluded from Git).
One task per session.

## Rules

- **File ownership** (detailed in `TASKS.md`):
  Ayat — `app/**/page.tsx`, `app/layout.tsx`,
  `app/globals.css`, `components/**`, `DESIGN.md`;
  Beksultan — `lib/**`, `app/api/**`, `scripts/**`,
  configuration files, `README.md`.
  Do not modify files assigned to someone else.

- **The frontend accesses data only through the defined contract**
  (`lib/types.ts`, functions in `lib/plan.ts`, `lib/sample.ts`,
  `lib/storage.ts`, `lib/ics.ts`, `lib/image.ts`, `/api/read-plan`).
  Do not perform financial calculations on the frontend or
  access AI services directly.
  Function signatures may only be changed by mutual agreement.

- **Dates** are `YYYY-MM-DD` strings (`lib/dates.ts`).
  **Monetary amounts** are integer cents and are formatted
  only by the UI using `formatUSD`.
  Obtain `today` in the browser using `todayISO()` and
  pass it into functions.

- Read localStorage only after mounting (`useEffect`).
  Invalid or corrupted data is automatically reset by
  `loadState()`.

- Use colors and fonts exclusively from the theme
  (`app/globals.css`). Do not hardcode hexadecimal colors
  inside components.
  Screen copy comes from `DESIGN.md`, with no Lorem Ipsum.
  Use Lucide icons, without emojis or AI-generated images.

- Every screen must include loading, empty and error states.
  Hide nonfunctional buttons.
  Sample data must be labeled "Sample data".

- AI services must only be accessed through `lib/llm.ts`.
  API keys must remain in the server-side `.env` file.
  Never expose them through `NEXT_PUBLIC_` variables.

- Tests are limited to `lib/plan.test.ts` (`npm test`)
  and one GitHub Action.
  If you change a calculation, update the corresponding
  test and `demo_inputs.md`.

- **Next.js 16.4 with `cacheComponents`** differs from
  previous versions you may be familiar with.
  Before writing code involving routing, caching or
  route handlers, read `node_modules/next/dist/docs/`.
  In a GET route handler that reads environment variables
  or the current time, call `await connection()`.

- Keep commits small and commit only under your own name,
  without `Co-Authored-By`.
  Do not use subagents.
  At the end of each session, update your assigned row
  in `TASKS.md` and the "Decisions" section in `BRIEF.md`.

## Code Map

- `lib/types.ts`
  — Frontend-to-backend contract.

- `lib/plan.ts`
  — Timeline, payment status, purchase affordability check,
  `fitsByDay`, best purchase day, Payday Sync
  (the day after payday), and **Guard: morning balance
  model, `debitRisks`, `moveAmount`**.

- `lib/plan.test.ts`
  — Expected demo calculation results and edge cases.

- `lib/dates.ts`
  — Timezone-independent dates, `formatUSD`, `formatShort`.

- `lib/sample.ts`
  — Sample data and Klarna demonstration text,
  generated relative to today's date.

- `lib/storage.ts`
  — localStorage with schema validation
  (`lib/schema.ts`, Zod).

- `lib/ics.ts`
  — Calendar functionality: an evening-before reminder
  about the next morning's payment
  ("before your paycheck lands"), recommended actions,
  and the `/?due=` link.

- `lib/image.ts`
  — Compress screenshots to 1280 px in the browser.

- `lib/llm.ts`, `lib/read-plan.ts`
  — AI functionality: each slot contains a list of models.
  On HTTP 429, 404 or 5xx errors, proceed to the next model.
  The time budget is 10 seconds, except for the final
  model (Gemma 4 31B), which has a 40-second budget.

- `app/api/read-plan`, `app/api/dispute`,
  `app/api/health`, `app/api/checkout` (including `/confirm`)
  — The application's only server-side endpoints.

- `lib/dispute.ts`
  — Dispute letter generation.
  A template is always available.
  AI-generated letters are used only if they preserve
  the original facts.

- `lib/stripe.ts`
  — Stripe integration restricted to `sk_test_` keys.

- `components/app-shell.tsx`
  — Shared layout for all pages:
  website header and application interface, including
  a sidebar starting at 1024 px, tabs, mobile bottom
  navigation and the "Sample data" banner.

- `app/tonight/page.tsx`, `components/concept/*`,
  `lib/concept.ts`
  — Tonight screen, `getConceptSample` sample data
  and refund tracking.

- `components/payments-list.tsx` and `planHistory`
  — Payment history.

- `app/page.tsx`
  — Landing page (`components/landing.tsx`).

- Deployment
  — Vercel. Pushing to `main` deploys to production.

- `scripts/smoke.mjs`
  — Post-deployment smoke testing.
  Run using `npm run smoke -- <url>`.