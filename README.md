# My Expenses

A personal finance PWA for one user. It tracks bank accounts, credit cards, cash, savings, FDs and loans. Every balance is worked out from a ledger of transactions.

Stack: Next.js 15 (App Router, TypeScript, Tailwind) and Supabase (Postgres + Auth). Both run on free tiers, hosted on Vercel.

## Status

- **Phase 0 + 1 (done)**: login, accounts, quick add (expense / income / transfer), history by month and account, home dashboard, installable PWA.
- **Phase 2 (done)**: card statements on the billing day, due-date tracking, instalment billing, the **Pay** tab ("Pay this month" checklist with the D tick), reminder banners on Home.
- **Phase 3 (done)**: Debts page with a payoff planner, money owed to me, reconcile.
- **Phase 4 (done)**: push notifications (a daily reminder job).
- **V3 (done)**: spending categories with monthly budgets, savings goals, and a plant on Home that tints the whole app.

The schema is in `supabase/migrations/0001_schema.sql`, plus `0002_push.sql` for push notifications `0003_instalments.sql` for converting purchases to instalments, `0004_instalment_marks.sql` for marking instalments paid, and `0005_v3.sql` for categories, budgets and goals (run each once in the SQL Editor). Until 0005 is run, the app works as before with the V3 features hidden.

## Setup (about 15 minutes)

### 1. Supabase

1. Create a project at supabase.com. Pick the free plan and the Singapore region (closest to Sri Lanka).
2. Go to **SQL Editor**, paste in all of `supabase/migrations/0001_schema.sql`, and click **Run**.
3. Go to **Authentication → Users → Add user → Create new user**. Use your email and a strong password, and tick "Auto confirm".
4. Go to **Authentication → Sign In / Providers** and turn **off** "Allow new users to sign up". This stops anyone else from creating an account.
5. Back in **SQL Editor**, run `supabase/seed.sql`. It creates your accounts, cards, fixed payments, the Buds instalment plan and your receivables.
6. Go to **Project Settings → API** and copy the Project URL and the anon (publishable) key.

### 2. Run locally

```bash
cp .env.example .env.local   # paste in the URL and key
npm install
npm run dev                  # http://localhost:3000
```

### 3. Set your real opening balances

The seed sets the cards from your available credit on 2 Nov (BOC owes 7,737.34, Com owes 35,394.56). The bank accounts and cash start at **0**. Before you add any transactions, open **Accounts → each bank / Cash → Edit account** and enter the real balance as of 2 Nov.

### 4. Deploy and install on your phone

1. Push the project to a **private** GitHub repo.
2. In Vercel, click **Add New → Project**, import the repo, and add the two `NEXT_PUBLIC_SUPABASE_*` variables.
3. On your S25 Ultra, open the Vercel URL in Chrome, then tap **⋮ → Add to home screen → Install**.

### 5. Turn on push reminders (Phase 4)

1. In Supabase **SQL Editor**, run `supabase/migrations/0002_push.sql`.
2. Make push keys: `npx web-push generate-vapid-keys`.
3. Add these to `.env.local` **and** to Vercel → Project → Settings → Environment Variables (see `.env.example`):
   - `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`: the two keys from step 2.
   - `VAPID_SUBJECT`: `mailto:` plus your email.
   - `SUPABASE_SERVICE_ROLE_KEY`: Supabase → Project Settings → API → `service_role`. Keep it secret; only the daily job uses it.
   - `CRON_SECRET`: any long random string.
4. Redeploy. `vercel.json` runs `/api/cron/reminders` every day at 02:30 UTC (8:00 am in Sri Lanka).
5. On your phone, open the installed app → **Accounts → Reminders on this phone → Turn on**, then tap **Send a test notification**.

## Using it

- **Pay tab**: everything to pay this month. Card bills appear on their statement day. Tap **D** to tick a fixed payment. If the payment has a "usually paid with" account, one tap records the expense. If not, pick the account first (or "Just tick"). Tap the filled **D** to undo.
- **Card statements**: amount = what you owed at the end of the statement day, minus instalments the bank holds but hasn't billed yet. Money paid into the card after the statement day counts toward that bill. To correct an amount, use **Correct amount** on the card page. **Reset to auto** goes back to the worked-out figure.
- **The October bill**: the app starts on 2 Nov, so it can't work out the 15 Oct statement (due 5 Nov). On each card page, tap **+ Add past statement** and enter what's still due.
- **Reconcile**: on any account, enter what your bank shows (for cards, the available credit). Any difference is booked as an adjustment.
- **Late card bills**: a new statement includes whatever was unpaid on the one before. The old bill then shows **On next bill** and only the new one counts as left to pay. Payments settle the overdue part first.
- **Instalments**: open a credit card purchase (History → tap it) → **Convert to instalments**. Enter the months, the interest rate (0 for interest-free), and optionally the monthly amount your bank quoted. The card debt stays as it is. Each statement bills one instalment, Home counts only that month's instalment (not the full price), and the Pay tab lists it as a payment for that month until the plan ends. **Undo conversion** removes the plan.
- **Marking an instalment paid**: Pay tab → **Instalments** → tap **D** on the row. Pick the bank account to record the payment into the card (it also counts toward that card's bill), or **Just tick** if you paid it as part of the full card bill. Paying the whole card bill marks its instalments paid automatically. Tap the filled **D** to undo.
- **Home**: runs on the pay cycle, from the 30th to the 29th (in February it starts on the last day). **Can spend now** is bank and cash, minus what each card needs this cycle, minus fixed payments still to pay. The figure under it is that amount shared over the days left before payday. **See breakdown** lists every part, what is not counted, and how it all adds up to net position. **Pay** on a payment opens it on the Pay tab. The bars under **This cycle** add up to Out: slide across them to read a day. Pay, Spending, budgets, History and the Excel export use calendar months.
- **Export to Excel**: History → pick a month → the download button at the top (or the **…** menu under This cycle on Home, for this month). The file has a summary, account balances, transactions, payments and money owed to you. It always covers every account, even when History is filtered.
- **Categories**: tap a chip when you add an expense (tap it again to clear). **Accounts → Categories and budgets** adds, renames, recolours or hides them. Give a fixed payment a category once and every tick from then on gets it.
- **Spending** (Home → **…** under This cycle, or Accounts): the month by category, next to the month before. Tap a row to see its payments in History. An instalment purchase counts only that month's instalment.
- **Budgets**: set a monthly limit on a category. Home shows a banner from 80% of the limit and again once you're over.
- **Savings goals** (Accounts → Savings goals): pick an account and a target. The account's whole balance is the progress, so use one that holds only that money. With a target date it shows how much to save each month. "Behind" means the balance is below a straight line from where the account stood when the goal began to the target on its date.
- **The plant**: compares your net position with the same day last month, sized against a month's money (income or spending, whichever is higher). Up 20% or more blooms, up 5% grows, within 5% is steady, down 5% is thirsty, down 20% wilts. It stays short of full bloom while any card is above 80% of its limit or a bill is overdue; See breakdown on Home says which. The colours of the whole app follow it. The thresholds are in `moodFor` in `src/lib/mood.ts`.
- **Debts**: set an interest rate on each card or loan (Edit account), then enter a monthly budget in the payoff planner.
- **Owed to me**: tap an item → **Record money received**. Partly paid and paid are set for you.

## How the money works

- Amounts are always positive. The From and To accounts decide the direction.
  - Expense: From = the account you paid with.
  - Income: To = the account the money went into.
  - Transfer: both. For example, a card payment is From Com Bank, To BOC CC.
- A credit card or loan balance below zero is money you owe.
- Transfers are never counted as spending. Paying a card is not money out, because the purchases on it already are. Repaying a loan is.
- The bank already holds the full remaining instalment amount against your card. So the Galaxy Buds plan never adds debt; it only tells the statement how much is billed each cycle.
- Plans with interest: the price is already on the card, but interest is charged month by month. The app books each month's interest on the card on the statement day (note "… interest (2/6)"), so the bill and the debt match the bank. Change the plan to change those charges.

## Checks

`npm test` covers the pay cycle dates and both totals. It needs Node 22.15 or later and no database.

## Project layout

```
src/app/(app)/             Home, Pay, Add, History, Accounts, Debts, Owed (behind login)
src/app/api/cron/          Daily reminder job (push notifications)
src/app/login/             Sign-in page
src/app/actions.ts         All server actions (create/update/delete)
src/app/manifest.ts        PWA manifest
src/components/            Forms, TxnRow, Reminders, PushToggle, BottomNav
src/lib/cycle.ts           Pay cycle dates
src/lib/totals.ts          Can spend, net position, money in and out
src/lib/upcoming.ts        Next unpaid bills
src/lib/statements.ts      Statement generation, instalment billing, payments per bill
src/lib/monthReport.ts     Data for the monthly Excel export
src/lib/monthWorkbook.ts   Builds the Excel file (served by /api/export)
src/lib/reminders.ts       Checklist, receivables and reminder rules (banners + push)
src/lib/payoff.ts          Debt payoff simulation
src/lib/                   Supabase clients, data helpers, formatting, types
src/middleware.ts          Session refresh + redirect to /login
public/sw.js               Service worker (installable + push)
supabase/                  Schema migrations + day-one seed
vercel.json                Cron schedule
```
