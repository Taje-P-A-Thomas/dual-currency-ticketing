# Dual-Currency Ticketing

![CI](https://github.com/Taje-P-A-Thomas/dual-currency-ticketing/actions/workflows/ci.yml/badge.svg)

Sell tickets in JMD and US dollars, scan QR passes at the gate and pay partners out in the currency they want.

**Live demo:** https://dual-currency-ticketing.vercel.app  
**Portfolio pillar:** Ventures & Strategy  
**More of my work:** [all projects](https://github.com/Taje-P-A-Thomas?tab=repositories)

![Screenshot of the events screen](docs/screenshot.jpg)

## The problem

Caribbean promoters sell to locals and visitors in two currencies, then have to work out who gets paid what after fees and conversion.

## What it does

Build events with standard, VIP and mystery tiers, share a public checkout, issue QR passes, check people in at the door and produce payout statements split between partners in JMD and USD.

- Events with standard, VIP and mystery-upgrade tiers
- Public checkout in JMD or USD, with fees passed on or absorbed
- Event page, checkout and passes in English, Spanish or French (picked from the browser, with a switch), prices also shown in Canadian dollars, euros or pounds, and event times on Jamaica's clock and the buyer's own
- QR passes and a gate check-in screen with duplicate detection
- Refunds, door sales and complimentary tickets
- Payout statements split between partners in JMD and USD

## Who it's for

Event promoters and venues. Checkout is a simulation and no money moves.

## How it works

Build events with standard, VIP and mystery tiers, share a public checkout, issue QR passes, check people in at the door and produce payout statements split between partners in JMD and USD.

## Built with

| | |
|---|---|
| **Languages** | JavaScript (JSX), SQL, CSS |
| **Tools** | Next.js 15 (App Router), React 19, Server Actions, Route Handlers, Neon Postgres (pg), shared @pillar/core package (sign-in, database, SVG charts), Vercel, QR code generation, two-currency money handling |
| **Architecture** | Browser → Next.js 15 App Router on Vercel (React Server Components and Server Actions) → tiered checkout, QR passes and payout engine → shared core: cookie sessions with scrypt-hashed passwords → Neon Postgres (own table prefix) |

## Accessibility and quality

- Every field has a name a screen reader reads out, including the fields inside tables.
- A "Skip to content" link, a clear keyboard focus ring, and dialogs that keep focus inside until you close them.
- Text colours meet contrast guidelines, and buttons are at least 40 px tall on phones.
- Loading, error and "page not found" screens, so nothing ever shows a blank page.
- A share image and preview text for links posted in chats and social apps.
- Security headers (HSTS, no-sniff, frame and referrer rules) on every response.

## Outcome

Faster sales, smooth gate check-in and payouts nobody argues about. Concept app: every company, person and figure in the demo is fictional.

## Checks

`npm run lint`, `npm run format:check`, `npm run typecheck` (JSDoc type check) and `npm test` (unit tests of the calculations and of sign-in) run anywhere.
`npm run build && npm run test:smoke` starts the app against a Postgres `DATABASE_URL` and opens every page.
GitHub Actions runs all of these on every push.

## Run it on your own computer

You need Node.js 20 or newer and a Postgres database (a free Neon one works).

```bash
npm install
cp .env.example .env.local    # then put your connection string in it
npx next dev -p 3109
```

Open http://localhost:3109 and press **Explore the demo account**. The app creates its own tables on first use and builds the demo account the first time someone opens it.

## Deploy on Vercel + Neon

1. In Neon, create a project, press **Connect**, turn on **Connection pooling** and copy the connection string (the host has `-pooler` in it).
2. In Vercel, import this repository as a new project. Leave **Root Directory** empty; Next.js is detected automatically.
3. Add one environment variable, `DATABASE_URL`, with the Neon string, and deploy.

Sign-in uses the database, so no other key is needed. The app's tables have their own prefix, so it can share a database with my other apps.

## Code layout

```
app/              pages, server actions and API routes (Next.js App Router)
components/       this app's React components
lib/              this app's logic and database helpers
packages/core/    shared core: sign-in, database helper, charts, formatting and styles
```

`packages/core` is the same small library all ten of my data and venture apps use, copied in so this repo stands alone.

## Card payments with PayPal's sandbox (optional)

The checkout works as a demo with no setup. To also show PayPal's test card buttons:

1. Sign in at developer.paypal.com, open **Apps & Credentials**, switch to **Sandbox** and create an app.
2. Copy its **Client ID**.
3. In Vercel, add the environment variable `NEXT_PUBLIC_PAYPAL_CLIENT_ID` with that value, then redeploy.

Sandbox payments use PayPal's fake test accounts and cards, so no real money moves.

## Licence

All rights reserved. Copyright (c) 2026 Tajé Pierre André Thomas. The code is published so people can read it; copying, modifying, distributing or using it needs his written permission. See [LICENSE](LICENSE).
