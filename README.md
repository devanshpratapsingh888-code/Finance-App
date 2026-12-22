# FinTrack

FinTrack is a personal finance dashboard. The React app lives in `frontend/` and runs with Vite and Tailwind CSS 3.

## Run locally

From the repository root:

```sh
cd frontend
npm ci
npm run dev
```

Open the local URL printed by Vite for the public landing page. After signing in, the dashboard is at `/dashboard`.

## Build and lint

From `frontend/`:

```sh
npm run build
npm run lint
```

## Backend integration tests

Use Node.js 24 LTS and run these commands from the repository root in PowerShell:

```powershell
cd backend
npm.cmd ci
npm.cmd test -- --reporter=verbose
```

Vitest runs the ES-module backend through Supertest. The suite starts a temporary MongoDB replica set on loopback, seeds its own fixtures, and removes its data on teardown. The first run downloads and caches a MongoDB executable. You can run the suite with no `.env`, Atlas connection string, or running FinTrack server.

## Auth and deployment

- Use a verified Resend sender and set `RESEND_API_KEY` and `RESEND_FROM_EMAIL` in `backend/.env` for signup and password recovery. A signup request returns `202` with the same body for new and registered addresses. The new account becomes active after the recipient opens the 15-minute link and chooses their name and password.
- Set `NODE_ENV=production` and an HTTPS `CLIENT_URL` for a deployed app. Serve API requests through HTTPS. If TLS ends at a reverse proxy, set `TRUSTED_PROXIES` to the comma-separated addresses or CIDRs of the proxies you operate. The last trusted proxy must replace incoming forwarding headers. Keep the API listener private behind it and exclude `/api` from CDN caching.
- Set `CLIENT_URL` to the exact frontend origin, including its port in development. Postman requests use the collection’s `clientOrigin` to match it. Store test credentials and verification tokens in local Postman variables.
- Deploy the API instances against the same MongoDB database for shared rate limits. Existing refresh cookies can obtain the updated session cookies on the next refresh. Existing users can still sign in.
- Retire the legacy demo when publishing FinTrack. On the same browser origin, the updated frontend removes the old sign-in marker and strips plaintext passwords from legacy records while preserving the remaining data.
