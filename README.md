# FinTrack

FinTrack is a MERN personal finance manager for tracking income, expenses, budgets, and savings goals in INR.

[Live app](https://finance-app-iota-orpin.vercel.app) · [API health](https://finance-app-iota-orpin.vercel.app/api/health)

## Problem

When transactions are split across statements, spreadsheets, and notes, it takes extra work to see where money went or whether a budget is on track. FinTrack puts those records in one place and turns them into cashflow reports, budget alerts, and savings progress.

## Features

- **Transactions and categories.** Record income and expenses, manage categories, and search, filter, and paginate the ledger. Export filtered transactions or preview a CSV import with validation errors and likely duplicates before saving.
- **Budgets and notifications.** Set weekly, monthly, or yearly spending limits by category. FinTrack tracks spending in the current period and sends one in-app alert per threshold at 80%, 90%, and 100%.
- **Budget suggestions.** Review suggested category limits for next month based on recent spending, recorded income, and active goals. Accept to create a budget, edit before saving, or dismiss for that month.
- **Unusual spending.** FinTrack flags an expense above 2.5 times its category median when at least five earlier expenses exist. Open the flagged transaction to mark it useful, mark it not useful, or dismiss it. Each flagged transaction creates at most one notification.
- **Recurring expenses.** Review repeat expenses detected from your history and confirm the ones you want to track. FinTrack sends an in-app reminder before each due date. You can stop reminders whenever needed.
- **Automatic monthly summaries.** Opt in from Settings to save one summary per completed month in Analytics. FinTrack calculates income, expenses, and net cash flow from the ledger and can ask Cloudflare to explain those totals.
- **Savings goals.** Set a target and optional deadline, add funds, and receive a notification when the target is reached. Goal contributions change savings without changing the transaction balance.
- **Dashboard and analytics.** Review balances, cashflow, expenses by category, recent transactions, and savings progress. Monthly and yearly views support date filters.
- **Spending forecast.** Estimate next calendar month’s total and per-category spending from the last three complete months. Analytics shows the recorded history, trend, and confidence for each estimate.
- **Assistant.** Ask about recorded monthly income, spending, payment methods, or savings goals. Review, start, and delete private chats. FinTrack calculates the amounts it displays in INR.
- **Account controls.** Verify a mailbox at signup, reset a password by email, and sign out of a revocable session. Manage profile preferences, change your password, download account data as JSON, or delete the account and its records.

## Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 19, Vite, React Router, Tailwind CSS 3, Recharts, Axios |
| Forms | React Hook Form and Zod |
| Backend | Node.js ES modules, Express, Mongoose, MongoDB |
| Email and hosting | Resend, Render, Vercel, MongoDB Atlas |
| Tests | Vitest, Supertest, and a disposable MongoDB replica set |

## Architecture

```mermaid
flowchart LR
    browser["Browser · React"] -->|"Same-origin /api requests"| edge["Vercel rewrite / Vite dev proxy"]
    edge --> api["Express API · Render in production"]
    api -->|"Mongoose"| db[("MongoDB replica set · Atlas in production")]
    api -->|"Account verification and recovery"| email["Resend"]
```

- [`frontend/`](frontend/) renders the app and sends same-origin API requests. [`vercel.json`](frontend/vercel.json) forwards `/api/*` to Render and serves `index.html` for client-side routes. In development, Vite proxies API requests to port 5000.
- [`backend/`](backend/) uses route handlers, controllers, and Mongoose models. Protected routes derive the owner from a verified session and scope user data to that owner. Access and rotating refresh tokens use HttpOnly cookies, with Secure enabled in production.
- Money is stored as integer paise. MongoDB aggregations calculate cashflow and budget spending from transaction records. MongoDB transactions also coordinate writes such as CSV import, alert creation, and account deletion.

## Screenshots

### Landing page

![FinTrack landing page with links to sign in and create an account](docs/screenshots/landing.png)

### Dashboard

![FinTrack dashboard showing INR balances, cashflow, expense categories, and recent activity](docs/screenshots/dashboard.png)

The dashboard screenshot uses synthetic records in a disposable local database.

## Local setup

Install **Node.js 24 LTS** and Git, and have a MongoDB replica set available. You can use an Atlas cluster or a local replica set. The write paths use MongoDB transactions.

```sh
git clone --branch fintrack https://github.com/devanshpratapsingh888-code/Finance-App.git
cd Finance-App
npm --prefix backend ci
npm --prefix frontend ci
```

Copy [`backend/.env.example`](backend/.env.example) to `backend/.env` and fill in the settings below. For Atlas, use a database user with `readWrite` on `fintrack` and allowlist the machine running the backend. Generate a secret and paste the output into the private env file.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
npm --prefix backend run seed
npm --prefix backend run dev
```

In a second terminal from the repository root, start the frontend.

```sh
npm --prefix frontend run dev -- --port 5173 --strictPort
```

Open [http://localhost:5173](http://localhost:5173) and verify that [`/api/health`](http://localhost:5173/api/health) returns `{"ok":true}`. Configure a Resend sender before testing signup or password reset.

### Development checks

```sh
npm --prefix backend test -- --reporter=verbose
npm --prefix frontend run lint
npm --prefix frontend run build
```

The backend suite starts its own loopback replica set and stubs email delivery. Its first run downloads a MongoDB binary. It requires no Atlas credentials or running app.

## Environment variables

Set these in `backend/.env` locally or in Render’s Environment settings for production. Keep credentials out of Git. The frontend requires no environment variables.

| Variable | Purpose |
| --- | --- |
| `PORT` | HTTP listener port. Defaults to `5000` locally. Render supplies its own `PORT`. |
| `MONGO_URI` | MongoDB connection string for the `fintrack` database. For Atlas, use `/fintrack` before any query options. |
| `JWT_SECRET` | At least 32 bytes. Use a separately generated random value in each environment. |
| `CLIENT_URL` | Exact frontend origin, such as `http://localhost:5173`. Production requires HTTPS. |
| `NODE_ENV` | `development` locally. Set `production` on Render to enforce HTTPS and Secure cookies. |
| `TRUSTED_PROXIES` | Comma-separated trusted reverse proxy addresses or CIDRs. Leave blank for direct local requests. Configure only the actual proxy hops in production. |
| `RESEND_API_KEY` | Sending-access API key for signup verification and password recovery. |
| `RESEND_FROM_EMAIL` | Sender address on a verified domain. Use `onboarding@resend.dev` for tests limited to your Resend account email. |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account ID for optional AI spending summaries. |
| `CLOUDFLARE_API_TOKEN` | Workers AI API token for the same account. Create it under **Workers AI → Use REST API**. [Cloudflare REST API setup](https://developers.cloudflare.com/workers-ai/get-started/rest-api/) |
| `FINTRACK_JOBS_SECRET` | A dedicated 32-byte random secret in hexadecimal. Store the same value in Render and the repository’s GitHub Actions secrets. |

For the hosted setup, use `backend/` as the Render service root and `frontend/` as the Vercel project root. Point both services at `fintrack`, set Render’s health check to `/api/health`, and allowlist the service’s outbound IP ranges in Atlas. In Postman, set `clientOrigin` to match `CLIENT_URL`.

### Scheduled jobs

1. Generate a new secret in a private terminal with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
2. Add it as `FINTRACK_JOBS_SECRET` to the Render backend's Environment settings and to the GitHub repository under **Settings → Secrets and variables → Actions → New repository secret**. Deploy the backend with that setting. [GitHub Actions secrets](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets)
3. On GitHub, open **Actions → FinTrack scheduled jobs → Run workflow** and confirm the run succeeds. The workflow calls Render at minute 17 every hour. It runs from the default branch and can also run on demand. Public repositories can have scheduled runs disabled after 60 days without repository activity. [GitHub scheduled workflow behavior](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)

To check a local backend configured with the same kind of secret, set `FINTRACK_JOBS_SECRET` in the current PowerShell session and run:

```powershell
Invoke-RestMethod -Method Post -Uri 'http://localhost:5000/api/internal/jobs/run' -Headers @{ Authorization = "Bearer $env:FINTRACK_JOBS_SECRET" }
```

## API overview

All routes are under `/api`. Account and finance endpoints require a valid session, except for the public authentication flows and health check. State-changing requests must come from the configured frontend origin.

| Area | Representative endpoints |
| --- | --- |
| Health | `GET /health` |
| Auth | `POST /auth/register`, `/auth/verify-email`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/forgot-password`, `/auth/reset-password`. `GET /auth/me` returns the current user. |
| Categories | `GET` and `POST /categories`. `PUT` and `DELETE /categories/:id`. |
| Transactions | `GET` and `POST /transactions`. `GET`, `PUT`, and `DELETE /transactions/:id`. |
| CSV | `GET /transactions/export`. `POST /transactions/import` previews a `text/csv` body. Resubmit the same file with `?confirm=true` and the preview token in `X-Import-Preview` to save. |
| Budgets | `GET` and `POST /budgets`. `GET`, `PUT`, and `DELETE /budgets/:id`. |
| Budget suggestions | `GET /budgets/suggestions` calculates suggestions without creating budgets. `POST /budgets/suggestions/:categoryId/dismiss` accepts the suggestion `month` (YYYY-MM). Accepting or saving an edited suggestion uses `POST /budgets`. |
| Goals | `GET` and `POST /goals`. `GET`, `PUT`, and `DELETE /goals/:id`. `POST /goals/:id/add-funds` adds funds. |
| Analytics | `GET /analytics/summary`, `/analytics/monthly`, `/analytics/categories`, and `/analytics/yearly`. |
| AI summaries | `POST /ai/monthly-summary` generates a summary for the current month with no request parameters. Set `aiConsent` through `PUT /users/me`. |
| Saved summaries | `GET /ai/monthly-summaries` lists the signed-in user's most recent saved summaries. Automatic generation requires `aiConsent` and `monthlySummaryConsent`. |
| Scheduler | `POST /internal/jobs/run` runs recurring reminders and monthly summaries. It authenticates with the dedicated bearer secret. |
| Assistant | `POST /ai/chat` accepts `question` and an optional `conversationId`. `GET /ai/conversations` lists chats. `GET` and `DELETE /ai/conversations/:id` open or delete one chat. |
| Spending forecast | `GET /ai/predictions` returns the next calendar month’s forecast, total and per-category history, trend, and confidence. It requires sign-in and uses no language model. |
| Notifications | `GET /notifications` and `/notifications/unread-count`. `PATCH /notifications/:id/read` and `/notifications/read-all`. `DELETE /notifications/:id`. |
| Unusual spending | `PATCH /transactions/:id/unusual-spending` accepts an `action` of `useful`, `not_useful`, or `dismiss`. |
| Recurring expenses | `GET /recurring` shows suggestions and confirmed schedules. `POST /recurring` accepts a suggestion’s `patternKey`. `PATCH /recurring/:id/stop` stops future reminders. |
| Account | `PUT /users/me` and `/users/me/password`. `GET /users/me/export`. `DELETE /users/me`. |

## Limitations

- The live deployment uses Resend’s test sender. Signup and reset emails were verified with the Resend account inbox. Delivery to other recipients requires a verified sending domain. [Resend test sender limits](https://resend.com/docs/guides/neon-integration)
- The free Render backend can spin down during inactivity, so an initial API request may take longer. [Render free instances](https://render.com/docs/free)
- Entries are added manually or imported from a CSV. CSV imports support up to 1 MB and 1,000 data rows. Changing the profile currency label does not convert or reformat INR amounts.
- Budget suggestions use the mean of the last three complete months. Each month needs recorded expenses, and the period needs recorded income. The calculation sets aside the remaining savings goal amount over the months through its deadline, or 12 months for an undated goal. An overdue goal contributes its full remaining amount to the set-aside. If spending exceeds income after goals, category suggestions are scaled proportionally. Categories with overlapping budgets are skipped, and FinTrack creates a budget only when the user accepts or saves an edited suggestion.
- Unusual spending checks new and imported expenses and reruns when an expense’s amount, date, type, or category changes. It uses transaction dates, with creation order to break ties. Existing expenses can establish the baseline. Feedback is stored with the flag.
- Recurring expense detection checks up to 5,000 expenses from the last four years. It requires three expenses in the same category with matching normalized titles, amounts within 10%, and roughly weekly, monthly, or yearly gaps. Confirmed schedules only create notifications. The external scheduler checks for reminders during the 24 hours before each UTC due date. A missed window is skipped.
- Automatic summaries use completed months selected by the account timezone and sum recorded income and expenses in integer paise. One saved summary is allowed per user and month. FinTrack saves the calculated figures first, then tries a Cloudflare explanation once when the shared daily quota allows. An unavailable explanation leaves the calculated summary visible.
- The spending forecast requires at least one expense in each of the last three complete calendar months. The three monthly totals are weighted 3, 2, and 1 from newest to oldest. Missing category spending in a recorded month counts as zero. Trend compares the oldest and newest complete months. Confidence is high when the three-month range is at most 20% of the mean, medium through 50%, and low above 50%. These labels describe historical consistency.
- AI summaries and Assistant explanations require opt-in in Settings. Analytics summaries send the month and combined income and expense totals to Cloudflare. Assistant sends only qualitative facts selected by FinTrack. Questions, chat history, transaction details, and account identifiers stay in FinTrack. Both features share five provider attempts per user per UTC day, including failed requests. [Cloudflare pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) · [Cloudflare data usage](https://developers.cloudflare.com/workers-ai/platform/data-usage/)
- Assistant covers this month and last month, month-to-month spending comparisons, and combined savings goals. It reports when records are insufficient. Each account can save 30 chats of up to 30 questions each. Users can access and delete their saved chats after turning AI off.
- Payment-method comparisons default to this month. Ask about last month to change the period. FinTrack calculates these comparisons from expenses, groups common aliases such as GPay and PhonePe under UPI, and marks missing or unrecognized methods separately. These answers use no Cloudflare calls.

## Roadmap

- Verify a sending domain so signup and password recovery are available to other users.
- Add browser-based regression tests for signup, password reset, and mobile layouts.
