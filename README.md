# FinTrack

FinTrack is a MERN personal finance manager for tracking income, expenses, budgets, and savings goals in INR.

[Live app](https://finance-app-iota-orpin.vercel.app) · [API health](https://finance-app-iota-orpin.vercel.app/api/health)

## Problem

When transactions are split across statements, spreadsheets, and notes, it takes extra work to see where money went or whether a budget is on track. FinTrack puts those records in one place and turns them into cashflow reports, budget alerts, and savings progress.

## Features

- **Transactions and categories.** Record income and expenses, manage categories, and search, filter, and paginate the ledger. Export filtered transactions or preview a CSV import with validation errors and likely duplicates before saving.
- **Receipts.** Scan a JPEG, PNG, or WebP receipt, review the suggested merchant, date, INR total, and expense category, then confirm to save. FinTrack warns when the same image is already attached to an expense. Signed links let the owner download saved images.
- **Budgets and notifications.** Set weekly, monthly, or yearly spending limits by category. FinTrack tracks spending in the current period and sends one in-app alert per threshold at 80%, 90%, and 100%.
- **Unusual spending.** FinTrack flags an expense above 2.5 times its category median when at least five earlier expenses exist. Open the flagged transaction to mark it useful, mark it not useful, or dismiss it. Each flagged transaction creates at most one notification.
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
| `GOOGLE_VISION_API_KEY` | Server-side API key restricted to Cloud Vision API. Enable Cloud Vision and billing in the Google Cloud project. [Vision setup](https://docs.cloud.google.com/vision/docs/setup) |
| `R2_RECEIPTS_BUCKET` | Name of a private Cloudflare R2 Standard bucket. Keep public access disabled. |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | R2 S3 credentials with object read and write limited to the receipts bucket. The bucket must be in the account identified by `CLOUDFLARE_ACCOUNT_ID`. [R2 credentials](https://developers.cloudflare.com/r2/api/tokens/) |

For the hosted setup, use `backend/` as the Render service root and `frontend/` as the Vercel project root. Point both services at `fintrack`, set Render’s health check to `/api/health`, and allowlist the service’s outbound IP ranges in Atlas. In Postman, set `clientOrigin` to match `CLIENT_URL`.

## API overview

All routes are under `/api`. Account and finance endpoints require a valid session, except for the public authentication flows and health check. State-changing requests must come from the configured frontend origin.

| Area | Representative endpoints |
| --- | --- |
| Health | `GET /health` |
| Auth | `POST /auth/register`, `/auth/verify-email`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/forgot-password`, `/auth/reset-password`. `GET /auth/me` returns the current user. |
| Categories | `GET` and `POST /categories`. `PUT` and `DELETE /categories/:id`. |
| Transactions | `GET` and `POST /transactions`. `GET`, `PUT`, and `DELETE /transactions/:id`. |
| CSV | `GET /transactions/export`. `POST /transactions/import` previews a `text/csv` body. Resubmit the same file with `?confirm=true` and the preview token in `X-Import-Preview` to save. |
| Receipts | `POST /receipts/preview` accepts raw JPEG, PNG, or WebP bytes with the matching content type. `POST /receipts/:id/confirm` accepts the reviewed `expense` and optional `allowDuplicate`. `GET /receipts/:id/link` provides a 60-second download URL for an attached receipt. |
| Budgets | `GET` and `POST /budgets`. `GET`, `PUT`, and `DELETE /budgets/:id`. |
| Goals | `GET` and `POST /goals`. `GET`, `PUT`, and `DELETE /goals/:id`. `POST /goals/:id/add-funds` adds funds. |
| Analytics | `GET /analytics/summary`, `/analytics/monthly`, `/analytics/categories`, and `/analytics/yearly`. |
| AI summaries | `POST /ai/monthly-summary` generates a summary for the current month with no request parameters. Set `aiConsent` through `PUT /users/me`. |
| Assistant | `POST /ai/chat` accepts `question` and an optional `conversationId`. `GET /ai/conversations` lists chats. `GET` and `DELETE /ai/conversations/:id` open or delete one chat. |
| Spending forecast | `GET /ai/predictions` returns the next calendar month’s forecast, total and per-category history, trend, and confidence. It requires sign-in and uses no language model. |
| Notifications | `GET /notifications` and `/notifications/unread-count`. `PATCH /notifications/:id/read` and `/notifications/read-all`. `DELETE /notifications/:id`. |
| Unusual spending | `PATCH /transactions/:id/unusual-spending` accepts an `action` of `useful`, `not_useful`, or `dismiss`. |
| Account | `PUT /users/me` and `/users/me/password`. `GET /users/me/export`. `DELETE /users/me`. |

## Limitations

- The live deployment uses Resend’s test sender. Signup and reset emails were verified with the Resend account inbox. Delivery to other recipients requires a verified sending domain. [Resend test sender limits](https://resend.com/docs/guides/neon-integration)
- The free Render backend can spin down during inactivity, so an initial API request may take longer. [Render free instances](https://render.com/docs/free)
- Entries are added manually or imported from a CSV. CSV imports support up to 1 MB and 1,000 data rows. Changing the profile currency label does not convert or reformat INR amounts.
- Receipt scanning supports images up to 5 MiB and 20 megapixels and sends a normalized JPEG to Google Cloud Vision for synchronous OCR. Suggestions need review, and unmatched fields remain blank. The temporary preview expires after 20 minutes. Confirmed images are stored privately in Cloudflare R2 and are queued for removal when the expense or account is deleted. Duplicate detection uses the exact uploaded bytes. [Google Cloud Vision data use](https://docs.cloud.google.com/vision/docs/data-usage)
- Unusual spending checks new and imported expenses and reruns when an expense’s amount, date, type, or category changes. It uses transaction dates, with creation order to break ties. Existing expenses can establish the baseline. Feedback is stored with the flag.
- The spending forecast requires at least one expense in each of the last three complete calendar months. The three monthly totals are weighted 3, 2, and 1 from newest to oldest. Missing category spending in a recorded month counts as zero. Trend compares the oldest and newest complete months. Confidence is high when the three-month range is at most 20% of the mean, medium through 50%, and low above 50%. These labels describe historical consistency.
- AI summaries and Assistant explanations require opt-in in Settings. Analytics summaries send the month and combined income and expense totals to Cloudflare. Assistant sends only qualitative facts selected by FinTrack. Questions, chat history, transaction details, and account identifiers stay in FinTrack. Both features share five provider attempts per user per UTC day, including failed requests. [Cloudflare pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) · [Cloudflare data usage](https://developers.cloudflare.com/workers-ai/platform/data-usage/)
- Assistant covers this month and last month, month-to-month spending comparisons, and combined savings goals. It reports when records are insufficient. Each account can save 30 chats of up to 30 questions each. Users can access and delete their saved chats after turning AI off.
- Payment-method comparisons default to this month. Ask about last month to change the period. FinTrack calculates these comparisons from expenses, groups common aliases such as GPay and PhonePe under UPI, and marks missing or unrecognized methods separately. These answers use no Cloudflare calls.

## Roadmap

- Verify a sending domain so signup and password recovery are available to other users.
- Add browser-based regression tests for signup, password reset, and mobile layouts.
- Add scheduled reminders for recurring bills.
