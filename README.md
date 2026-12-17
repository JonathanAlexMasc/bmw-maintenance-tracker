# BMW Maintenance Tracker

A Next.js web app for tracking BMW maintenance items, upcoming service, and estimated costs.

## Project Structure

```text
├── web/            Next.js app, dashboard, and API routes
└── package.json    Root workspace configuration
```

## Stack

- Next.js App Router
- React
- TypeScript
- Plain CSS
- Next.js route handlers for API endpoints
- Prisma
- PostgreSQL for hosted persistence

## Getting Started

Install dependencies:

```bash
npm install
```

Run the app:

```bash
npm --workspace=web run dev
```

The app will be available at `http://localhost:3000`.

Set `DATABASE_URL` to a seeded PostgreSQL database for garage reads and writes.

## Database Setup

Create a Postgres database with Vercel Postgres, Neon, or Supabase, then set
`DATABASE_URL` in `web/.env`:

```bash
cp web/.env.example web/.env
```

Push the schema and seed your BMW data:

```bash
npm --workspace=web run db:push
npm --workspace=web run db:seed
```

For Vercel, add the same `DATABASE_URL` in Project Settings -> Environment
Variables, then redeploy.

## Owner sign-in

Anyone can view the dashboard. Only GitHub user JonathanAlexMasc (numeric ID
94260151) can change mileage, create maintenance items or mark them done.
Editing stays locked until the following production setup is complete.

1. Register a dedicated [GitHub OAuth app](https://github.com/settings/applications/new).
   Use the live HTTPS site as the homepage and append `/api/owner` to that
   origin for the authorization callback. Always sign in on this same domain.
2. In the Vercel project, set `GARAGE_GITHUB_CLIENT_ID` and
   `GARAGE_GITHUB_CLIENT_SECRET` for Production only. Keep the secret out of
   Git, client code and logs. Redeploy. The old GARAGE_OWNER_KEY is unused.
3. Select **Owner sign in** and authorize with the owner account. Sign out
   before leaving a shared device. Sessions expire after eight hours.
   Rotating the OAuth secret and redeploying invalidates prior sessions on
   that deployment. Restrict old deployment URLs and keep previews away
   from production data.

The OAuth flow uses state and PKCE, checks the profile server-side and
discards the GitHub token. The browser receives a signed HttpOnly cookie.
Writes require the cookie and the X-Garage-Action header set to 1.
Vercel preview deployments stay read-only. For local testing use a separate
OAuth app with a localhost callback and the two variables in web/.env.

## Updating the odometer

After sign-in, choose **Update mileage**, enter the new total miles and
choose **Save reading**. Reopen the editor for dated readings. Only increasing
whole numbers are accepted. Verify the value before saving.

## API Routes

The backend logic now lives inside the Next.js app:

```text
GET  /api/health
GET  /api/v1/status
GET  /api/v1/garage
PATCH /api/v1/garage
GET  /api/v1/maintenance-items
POST /api/v1/maintenance-items
PATCH /api/v1/maintenance-items/:id
GET  /api/v1/service-records
```

## Current Data Model

The canonical seed is `web/data/garage.json`, and Prisma maps it to Postgres
tables for vehicles, maintenance items, service records, and research sources.
The dashboard displays changes after the server confirms each write.

## Useful Commands

```bash
npm run build
npm --workspace=web run build
npm --workspace=web run db:push
npm --workspace=web run db:seed
```

## Deploy On Vercel

Import the repo in Vercel and use:

```text
Framework Preset: Next.js
Root Directory: web
Build Command: npm run build
Output Directory: .next
Install Command: npm install
```

After connecting a Postgres database in Vercel, seed it once from your local
machine with the production `DATABASE_URL`, or run the seed command from a
trusted environment that has access to that URL.

Or deploy from the CLI:

```bash
cd web
vercel --prod
```
