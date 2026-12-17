# FETCH — The Market Mood, Quantified

**Live site:** [stock-sentiment-fetch.vercel.app](https://stock-sentiment-fetch.vercel.app/)

FETCH is a stock news & sentiment aggregator for Indian equities. It pulls
**real** financial headlines and **real** price data for NSE/BSE stocks and
distills them into one honest, visual sentiment signal — helping retail
investors gauge market mood without reading dozens of articles.

> **Core principle:** every number shown is traceable to an actual live fetch.
> Nothing is mocked, simulated, backfilled, or fabricated — anywhere, ever.
> When a source is down, the UI shows a clear "data may be stale" indicator
> and falls back to the last-known-good values instead of crashing.

---

## ✨ Features

- **Live market dashboard** — a curated Nifty-50 subset with price, 1-day move,
  today's mood bar, 7-day average sentiment, and 14-day news counts.
- **Universal search** — look up *any* NSE/BSE stock by ticker or name; stocks
  outside the curated list are resolved and fetched on demand.
- **Per-stock sentiment page** — aggregate score (−1…+1), bullish/neutral/bearish
  breakdown, and a **price × sentiment overlay chart** aligned to trading days.
- **Real news feed** — recent headlines with per-item sentiment, each linking out
  to the original publisher (short verbatim excerpts only; nothing rewritten).
- **Sentiment-shift alerts** — in-app feed triggered when a stock's day-over-day
  sentiment swings sharply (|Δ| ≥ 0.30).
- **Anonymous watchlist** — pin stocks against a cookie; no account, no PII.
- **Public accuracy ledger** — transparent directional hit-rate computed only
  from real stored sentiment vs. real next-day prices, including the misses,
  with an honest disclosure of the actual number of real sentiment days it's
  built on.
- **"Data may be stale" indicator** — shown on every row and page whenever the
  last successful fetch is older than the refresh window.

---

## 🧱 Tech stack

| Layer            | Choice                                              |
| ---------------- | --------------------------------------------------- |
| Framework        | Next.js (App Router) + React + TypeScript           |
| Styling          | Tailwind CSS (strict black-and-white design system) |
| Database / ORM   | PostgreSQL + Drizzle ORM                             |
| Prices           | Yahoo Finance public chart API (keyless)            |
| News             | Google News RSS — India edition (keyless)           |
| Search           | Yahoo Finance public search API (keyless)           |
| Sentiment model  | Deterministic, published finance lexicon scorer     |

Every third-party service used has a genuinely free, keyless tier.

---

## 🚀 Getting started

### Prerequisites
- Node.js 18+
- A PostgreSQL instance

### Setup

```bash
# 1. Install dependencies (exact versions from package-lock.json)
npm ci

# 2. Configure environment
cp .env.example .env
# then edit .env and set DATABASE_URL (and CRON_SECRET for production)

# 3. Apply the database schema
npx drizzle-kit push

# 4. Run the dev server
npm run dev
```

Open http://localhost:3000. On first load the app auto-fetches live data for
stale symbols (it may take a few seconds to populate a cold database).

### Production

```bash
npm run build
npm run start
```

---

## 🚢 Deploy to Vercel (recommended)

The project is fully Vercel-compatible. Zero config beyond environment variables.

### One-click deploy

1. Push this repo to GitHub.
2. Open [vercel.com/new](https://vercel.com/new) and import the repo.
3. Vercel auto-detects Next.js and pre-fills:
   - **Framework Preset:** Next.js
   - **Build Command:** `next build`
   - **Output Directory:** `.next`
   - **Install Command:** `npm ci`
4. Add these **Environment Variables** in Vercel's project settings:
   - `DATABASE_URL` — provision a free Postgres via Vercel's **Storage → Postgres** integration (Neon-powered, 256 MB free) or paste a connection string from Supabase/Neon free tiers.
   - `CRON_SECRET` — run `openssl rand -hex 32` locally and paste the output.
   - (Optional) `RETENTION_DAYS` — how many days of news/sentiment to keep (default 14).
   - (Optional) `LOG_LEVEL=debug` — verbose logs for debugging.
5. Click **Deploy**. Vercel runs `npm ci` + `next build` automatically.

### Vercel Cron Jobs (automated, built-in)

This repo ships a `vercel.json` with a 45-minute cron schedule. Vercel picks it up automatically after deploy:
- Every 45 minutes Vercel pings `/api/cron/refresh` with `Authorization: Bearer ${CRON_SECRET}`.
- The endpoint refreshes every stale stock, logs results, and runs the retention cleanup pass.
- Hobby plan: up to 2 cron jobs per project (plenty for FETCH).

**Verify it's running:** in Vercel's dashboard → Project → Crons. You should see the `*/45 * * * *` entry listed. Logs appear in Project → Logs → Function Logs (component: `scheduled-refresh`).

### GitHub Actions fallback (belt + suspenders)

The repo also includes `.github/workflows/refresh.yml`, which pings the same cron endpoint every 45 minutes from GitHub's side. If Vercel's native cron ever stops (e.g. plan change), this keeps data fresh automatically. Set `FETCH_CRON_URL` and `CRON_SECRET` as repo secrets.

---

## 🗃️ Data retention

News, sentiment snapshots, price bars, alerts, and daily budget counters grow with every refresh. To keep storage bounded, every scheduled refresh run ends with an automated cleanup pass.

| Data                    | Default retention | Env var                     |
| ----------------------- | ----------------- | --------------------------- |
| News items              | 14 days           | `RETENTION_DAYS`            |
| Sentiment snapshots     | 14 days           | `RETENTION_DAYS`            |
| Daily price bars        | 180 days          | `RETENTION_DAYS_PRICE_BARS` |
| Sentiment-shift alerts  | 90 days           | `RETENTION_DAYS_ALERTS`     |
| Daily budget counters   | 7 days            | Hardcoded (tiny, transient) |

The retention pass runs at the **end** of each refresh (so we never delete what we just fetched) and is logged as component `cleanup`. The defaults are tuned for:
- A free-tier Postgres (Supabase 500 MB / Vercel Postgres 256 MB) running for months without hitting storage limits.
- A meaningful short-term trend visible on the dashboard (14 days).
- Enough price history for the overlay chart and accuracy ledger (180 days).

**To extend retention later:** bump the env var and redeploy. No migration needed — cleanup only deletes rows older than the threshold.

---

## ⏰ Automated refresh (no manual updates required)

FETCH has **three independent layers** of scheduled refresh so the app stays
up-to-date even if one layer is misconfigured. Any single one of them is
enough to keep data fresh:

### 1. GitHub Actions cron (RECOMMENDED — works on any host)

A workflow at `.github/workflows/refresh.yml` runs every **45 minutes** and
calls your deployed app's cron endpoint. This is the most reliable option
because it doesn't depend on your hosting provider's cron feature.

**Setup:**
1. Generate a secret: `openssl rand -hex 32`
2. Set it as `CRON_SECRET` on your deployed app's environment variables.
3. In GitHub repo → Settings → Secrets and variables → Actions, add:
   - `FETCH_CRON_URL` = the full URL of your deployed app (e.g. `https://fetch.example.com`)
   - `CRON_SECRET` = the same secret from step 1

That's it. GitHub will ping your app every 45 minutes, forever, for free.

### 2. Hosting-platform cron

Most free hosts (Vercel, Render, Netlify, Railway, etc.) support scheduled
HTTP pings. Point one at:

```
GET https://your-app.example.com/api/cron/refresh
Authorization: Bearer <CRON_SECRET>
```

### 3. In-app AutoRefresh

The dashboard page itself will kick off a background refresh for stale symbols
on first visit (rate-limited to once per 10 minutes per browser). This is a
fallback — not a substitute for a real cron.

### How the refresh job works

`runScheduledRefresh()` in `src/lib/market.ts`:

1. Loads the curated 15-stock universe plus **every dynamically-resolved stock
   anyone has ever looked up** (stored in the `meta` table).
2. Refreshes each one sequentially if its 30-minute cooldown has expired.
3. Stores structured JSON logs for every success, warning, and error — visible
   in your hosting platform's log viewer.
4. Persists the last-run report to the database for inspection.
5. Is idempotent and concurrency-safe: per-symbol cooldowns in Postgres act as
   a distributed lock so overlapping runs never double-spend API budget.

---

## 🔌 External APIs — docs, limits, and what to do if they break

### Yahoo Finance chart API (prices)
- **Endpoint:** `https://query1.finance.yahoo.com/v8/finance/chart/{SYMBOL}`
- **Code:** `src/lib/providers/yahoo.ts`
- **Free-tier limit:** No published cap; enforced by FETCH at **2,000 calls/day**
  via `BUDGETS.YAHOO_CHART` in `src/lib/budget.ts`.
- **Docs:** No official public docs (it's Yahoo's internal API); community
  reference at `https://github.com/patelneel/yahoo-finance-api-docs`.
- **Failure modes:** HTTP 404 (symbol changed — Yahoo returns `.BO` fallback
  automatically), HTTP 429 (rate limited — budget prevents this), transient
  5xx (retried 3× with exponential backoff).
- **If it changes:** Swap `fetchYahooDaily()` to use Alpha Vantage's
  `TIME_SERIES_DAILY` endpoint. Add `ALPHA_VANTAGE_API_KEY` to env, keep the
  same `PriceBar`/`QuoteData` return types.

### Google News RSS (headlines)
- **Endpoint:** `https://news.google.com/rss/search?q=...&hl=en-IN&gl=IN&ceid=IN:en`
- **Code:** `src/lib/providers/news.ts`
- **Free-tier limit:** No published cap; FETCH enforces **1,500 calls/day**
  via `BUDGETS.GOOGLE_RSS`.
- **Failure modes:** Transient timeouts (retried 3×), geo-blocking (unlikely for
  RSS), format changes (XML parser is tolerant of extra fields).
- **If it changes:** Swap `fetchGoogleNews()` for a free news API like
  NewsData.io (free tier: 200 calls/day) or MediaStack. Keep the same
  `RawNewsItem` return shape.

### Yahoo Finance search API (ticker lookup)
- **Endpoint:** `https://query1.finance.yahoo.com/v1/finance/search?q=...`
- **Code:** `src/app/api/search/route.ts`
- **Free-tier limit:** FETCH enforces **1,500 calls/day** via `BUDGETS.YAHOO_SEARCH`.
- **If it changes:** Replace with a static NSE ticker list CSV (free download
  from nseindia.com) bundled at build time.

---

## 🛡️ Reliability features

| Concern                  | How it's handled                                                                 |
| ------------------------ | -------------------------------------------------------------------------------- |
| Transient API failures   | 3 retries with exponential backoff + full jitter (`src/lib/retry.ts`)            |
| Slow/hanging APIs        | 12-second hard timeout per attempt, abort controller-based                          |
| Free-tier rate limits    | Daily per-provider budgets tracked in Postgres (`src/lib/budget.ts`)              |
| Provider completely down | Last-known-good data shown with a clear **"Data may be stale"** badge              |
| Symbol changes (demerger)| `.NS` → `.BO` fallback; dynamic resolution via Yahoo metadata                      |
| Client abuse             | Per-IP rate limiting on all mutating/search endpoints                              |
| Secret leaks             | All keys in env vars only; CSP, HSTS, nosniff headers in `next.config.ts`          |
| Error visibility         | Every API/job failure logged as structured JSON (stdout/stderr)                   |
| Concurrent cron runs     | Per-symbol cooldowns in Postgres act as a distributed lock                        |

---

## 🗂️ Project structure

```
src/
├── app/
│   ├── page.tsx                 # Market dashboard
│   ├── stock/[symbol]/page.tsx  # Per-stock sentiment page (dynamic symbols)
│   ├── accuracy/page.tsx        # Public accuracy ledger
│   └── api/                     # Route handlers
├── components/                  # UI (chart, tables, search, gauges, stale badge)
├── lib/
│   ├── providers/               # yahoo.ts, news.ts (external API wrappers)
│   ├── market.ts                # Fetch → store → aggregate → accuracy → cron job
│   ├── sentiment.ts             # Transparent lexicon scorer
│   ├── stocks.ts                # Curated universe + symbol resolution
│   ├── retry.ts                 # Exponential backoff + timeout wrapper
│   ├── budget.ts                # Daily free-tier budget tracker (Postgres)
│   ├── logger.ts                # Structured JSON logger for monitoring
│   └── ...
└── db/                          # Drizzle schema + client

.github/workflows/refresh.yml    # Scheduled 45-minute GitHub Actions cron
```

---

## 📊 Monitoring (free tier)

All events are logged as one JSON object per line to stdout/stderr. Every
hosting platform (Vercel, Render, Netlify, Railway, etc.) shows these logs
for free in their web dashboards.

**Key log components to watch for:**
- `level: "error"` — something failed (provider down, budget exhausted, etc.)
- `level: "warn"` — retries happening or approaching limits
- `component: "scheduled-refresh"` — summary line for every cron run with
  counts of refreshed/skipped/errored stocks

No paid monitoring tool is required — a weekly glance at the logs is enough
for early traffic levels.

---

## 🔒 Security notes

- All secrets are read from server-side env vars — never shipped to the client.
- Inputs validated with Zod; API routes rate-limited per client IP.
- Security headers (CSP, HSTS, nosniff, Permissions-Policy) set in `next.config.ts`.
- Only minimal data stored (anonymous watchlist cookie); no PII collected.
- `.env` is git-ignored; never commit real secrets.

---

## ⚠️ Disclaimer

FETCH is **not investment advice**. Sentiment is a signal, not a prediction.
The lexicon scorer can misread sarcasm and financial jargon — a limitation
stated openly in-app and tracked publicly on the accuracy ledger.

---

## 📦 Dependency policy

All dependency versions are **pinned to exact versions** in `package.json`, and
`package-lock.json` is committed. This means:
- `npm ci` produces an identical dependency tree every time.
- No surprise breaking changes from caret/tilde ranges.
- Renovatebot/Dependabot can be enabled later for controlled updates.

Dependencies used are all widely-used, actively maintained, MIT/BSD-licensed:
Next.js, React, Drizzle ORM, pg, Tailwind CSS, Zod, fast-xml-parser.

---

## 📄 License

MIT — see [LICENSE](./LICENSE).
