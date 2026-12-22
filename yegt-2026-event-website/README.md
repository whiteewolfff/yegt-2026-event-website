# YEGT 2026 – Year-End Get Together website

Public, dark navy-and-gold event site for the **Local Congregation of Maliwalo** (Christian Family Organizations – Ecclesiastical District of Tarlac City, Tarlac).

* Hero, two live countdowns (Asia/Manila, explicit `+08:00` timestamps), photo/video upload, Telegram QR, footer.
* Visitors upload photos/videos **without any account, name or caption**. Files go **browser → private Cloudflare R2** (signed URLs), then a **durable queue (QStash)** delivers each file to your Telegram chat through your bot.
* One codebase deploys to **both Netlify and Vercel**.

> **Stack note.** The brief suggested React + Vite plus separate Netlify/Vercel function folders. This project uses **Next.js (App Router) + TypeScript** instead: it is still React, still serverless, and both Netlify (official Next.js runtime) and Vercel deploy it natively. All backend logic lives once in `src/server/*`; the API route files in `src/app/api/**` are thin adapters that run as **Netlify Functions** on Netlify and **Vercel Functions** on Vercel – so both platforms behave identically, with no duplicated code and no always-on server. Next.js handles routing (`/`, `/api/*`), so no SPA fallback rules are needed.

---

## 1. Quick start

```bash
npm install
cp .env.example .env.local     # fill in the values (see §3)
npm run dev                    # http://localhost:3000
npm run build                  # production build
npx tsc --noEmit               # type check
npm run lint
```

The page, countdowns and QR work without any keys. Uploads need §3 configured (the UI says "uploads not available yet" until then).

### Add the original Telegram QR image (required step)

Save your **unmodified** QR picture as:

```
public/images/telegram-qr.png
```

It is shown as-is (plain `<img>`, no resizing/re-encoding/recolouring) inside a white card, linked to <https://t.me/MALIWALOYEGT2026>. Until the file exists, the page shows a Telegram link card instead.

### Change the countdown dates

Everything is in **`src/config/event.ts`**:

```ts
export const GET_TOGETHER_TARGET       = "2026-12-28T17:00:00+08:00";
export const ROAD_TO_CENTENNIAL_TARGET = "2027-05-08T00:00:00+08:00";
```

The `+08:00` offset makes the moment absolute, so every visitor sees the same countdown regardless of device time zone. The page additionally corrects for a wrong device clock using the server clock (`/api/time`). No EST/other time zones are displayed anywhere.

---

## 2. How uploads work

```
Browser                     Serverless API (Netlify/Vercel)         R2 (private)     QStash          Telegram
  │ POST /api/uploads/session  (Turnstile token) ─► signed 1h session
  │ POST /api/uploads/init     (id, name, type, size) ─► validates, rate-limits,
  │                              returns short-lived signed PUT URL(s) (multipart > 100 MB)
  │ PUT file ───────────────────────────────────────────────────────►│  (direct, never through a function)
  │ POST /api/uploads/complete ─► HEAD size + magic-byte check ─► publish job ─►│
  │                                                                             │ POST /api/jobs/deliver (signed)
  │                                          read object ◄──────────────────────┤ ──► sendPhoto / sendVideo / sendDocument
  │ GET /api/uploads/status (poll) ◄── status recorded in Redis ◄── ok + message_id confirmed
```

* **Success is only shown after Telegram confirms** (`ok:true` + `message_id`). Between "stored" and "delivered" the UI says *"Uploaded · delivering to Telegram…"*.
* **Delivery method:** images ≤ 10 MB (JPG/PNG/WEBP) → `sendPhoto`; other/larger images (HEIC, big photos) → `sendDocument`; MP4/MOV → `sendVideo` (falls back to `sendDocument` if Telegram refuses); everything else → `sendDocument`. No caption, no name, no visitor information is attached. Telegram filenames are `YEGT26-<upload-id>.<ext>`.
* **Files over Telegram's 50 MB cloud-Bot-API limit** are kept in R2 and a text message with a **secure, expiring download link** (default 7 days) is sent to you. The site tells visitors it was *stored with a link sent*, never that it was delivered as an attachment. (`DELETE_AFTER_SUCCESS` never deletes those.)
* **Reliability:** exponential backoff (1 s, 2 s, 4 s) for 5xx/network errors, honours `retry_after` on 429 (long waits are handed to QStash via `Retry-After`), QStash retries with its own backoff, and a failure callback marks permanently failed uploads so the visitor gets a **Retry** button.
* **No duplicates:** each file has one client-generated UUID for its whole life. The server record, a per-upload Redis lock, an "already delivered" check, and QStash `deduplicationId` make repeated `init`/`complete`/job calls harmless. (Residual edge: if a function crashes in the milliseconds between Telegram accepting a file and the record being saved, a queue retry could resend that one file.)
* **Concurrency control:** ≤ 3 files and 4 multipart parts at once per browser; ≤ `MAX_CONCURRENT_DELIVERIES` (default 4) Telegram deliveries across all instances; each delivery holds one ≤ 50 MB file in memory, never more.

### Limits (honest numbers)

| Item | Default | Notes |
|---|---|---|
| Files per visitor | none | No arbitrary cap. |
| Max size per file | 2 GB (`MAX_FILE_SIZE_MB`) | Multipart up to ~9000 parts. R2's own limit is far higher. |
| Telegram attachment | 50 MB (`TELEGRAM_MAX_UPLOAD_MB`) | Telegram cloud Bot API limit; larger → secure link. |
| Photo via `sendPhoto` | 10 MB | Larger → `sendDocument` (original quality). |
| Storage / bandwidth | Your R2, Upstash, host plans | Capacity is **not** literally unlimited – watch provider quotas and free-tier limits. |

---

## 3. Services & environment variables

All variables are listed in `.env.example`. Server variables are read only by `src/server/*` / API routes. The **only** browser-visible variable is `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (a public key by design). The bot token never reaches client code, responses, or the repo.

| Variable | Where it comes from |
|---|---|
| `TELEGRAM_BOT_TOKEN` | @BotFather. Enter **only** in the Netlify/Vercel dashboard. If it was ever shared or committed, revoke it in BotFather (`/revoke`) and use the new one. |
| `TELEGRAM_CHAT_ID` | `1789332292` (preset). Open your bot in Telegram and press **START** once so it may message you. |
| `TELEGRAM_MAX_UPLOAD_MB` | Optional, default 50. |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_ENDPOINT` | Cloudflare → R2 (see §3.1). `R2_ENDPOINT` optional when the account id is set. |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Upstash console → Redis database → REST API. |
| `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` | Upstash console → QStash → Details. |
| `QSTASH_RETRIES` | Optional, default 3 (free plan max). |
| `TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Cloudflare → Turnstile → Add site (Managed). Hostname: your domain. (Replaces the brief's `VITE_` name because Next.js uses `NEXT_PUBLIC_`.) |
| `SITE_URL` | Your final public URL, e.g. `https://yegt2026.netlify.app` (no trailing slash). QStash calls back to it, so it must be publicly reachable. |
| `DELETE_AFTER_SUCCESS` | `true` removes the R2 copy after Telegram confirms delivery. |
| `MAX_FILE_SIZE_MB`, `LINK_EXPIRY_HOURS`, `MAX_CONCURRENT_DELIVERIES`, `RATE_LIMIT_UPLOADS_PER_10_MIN`, `UPLOAD_SESSION_SECRET` | Optional tuning, see `.env.example`. |

### 3.1 Cloudflare R2 (private bucket)

1. R2 → **Create bucket** (keep it **private** – do not enable public access / r2.dev).
2. R2 → **Manage API tokens** → create a token with **Object Read & Write** on that bucket → copy Access Key ID and Secret.
3. Bucket → **Settings → CORS policy** (lets browsers PUT with signed URLs; `ETag` must be exposed for multipart):

```json
[
  {
    "AllowedOrigins": ["https://YOUR-SITE-URL"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["content-type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

4. Bucket → **Settings → Object lifecycle rules** (retention policy): *abort incomplete multipart uploads after 1 day*, and *delete objects with prefix `uploads/` after e.g. 14 days* (safety net; keep ≥ 7 days if you rely on secure links for oversized files – use 8+ days).

### 3.2 Telegram bot

1. @BotFather → `/newbot` (you already have one). Copy the token into the host dashboard as `TELEGRAM_BOT_TOKEN`.
2. Open your bot, press **START** (bots can't message you first).
3. Test from your computer (never commit the token):
   `curl "https://api.telegram.org/bot<TOKEN>/sendMessage?chat_id=1789332292&text=hello"`

### 3.3 Queue / background processing (Upstash QStash)

Create a QStash account, copy the three keys. Jobs are published to `SITE_URL/api/jobs/deliver`; **every job request's `Upstash-Signature` is verified** with the signing keys (unsigned/forged calls get 401). Retries use QStash's backoff; when exhausted, `/api/jobs/failed` marks the upload failed so the visitor can retry. Create an Upstash **Redis** database too (records, rate limits, locks).

### 3.4 Turnstile

Create a Turnstile site, set both keys. The widget is invisible unless Cloudflare needs a challenge. If `TURNSTILE_SECRET_KEY` is empty the check is skipped (rate limiting still applies) – **set it before the event**.

---

## 4. Deploy to Netlify

1. Push this repo to GitHub (`.env*` is git-ignored; only `.env.example` is committed).
2. Netlify → **Add new site → Import from Git**. `netlify.toml` already sets `npm run build`, Node 20 and the official `@netlify/plugin-nextjs` runtime (API routes become Netlify Functions automatically).
3. **Site settings → Environment variables:** add everything from §3 (including the bot token). Set `SITE_URL` to your Netlify URL/custom domain.
4. Deploy, then update the R2 CORS `AllowedOrigins` and Turnstile hostname to the final domain.
5. Function timeouts: Netlify synchronous functions default to ~10–26 s (adjustable per plan). Typical deliveries of ≤ 50 MB finish within that; for very slow links raise the function timeout in your Netlify plan settings. The oversized-file link path is instant.

## 5. Deploy to Vercel

1. Push to GitHub → Vercel → **Add New… → Project** → import. Framework auto-detects as Next.js; `vercel.json` sets headers and `maxDuration` (300 s for the delivery job, 30 s for upload APIs – longer durations require a plan/Fluid compute that allows them; lower the numbers in `vercel.json` if the deploy complains).
2. **Settings → Environment Variables:** add everything from §3 for *Production* (and Preview if you want to test). `SITE_URL` = your production URL.
3. Deploy, then fix R2 CORS + Turnstile hostname for the final domain.

## 6. Testing checklist

```bash
npm run build && npx tsc --noEmit && npm run lint
curl -s https://YOUR-SITE/api/health           # {"ok":true}
curl -s https://YOUR-SITE/api/config           # shows uploadsEnabled:true when all keys are set
curl -s https://YOUR-SITE/api/time
```

Then in a browser: pick a JPG and an MP4 → **UPLOAD** → each should reach **Delivered ✓** and appear in your Telegram chat as an actual photo/video. Try a file larger than 50 MB to see the secure-link message, and turn off Wi-Fi mid-upload then press **RETRY** to confirm no duplicates.

## 7. Security summary

* Bot token, R2 keys, QStash and Redis credentials: server environment only; error messages are scrubbed of secrets.
* Private bucket, never publicly writable; uploads only via signed URLs valid 1 h and bound to the declared content type; size and magic bytes re-checked server-side; wrong files are deleted.
* Extension + MIME allow-list, size limits, request-body size caps, strict JSON validation, UUID upload ids.
* Turnstile + HMAC-signed short-lived sessions + per-IP rate limiting (hashed IPs) + same-origin checks on all browser APIs.
* Background endpoints require a valid QStash signature; the Telegram API is reachable only from server code.
* Security headers + CSP (production), `.gitignore` for secrets.

## 8. Project layout

```
src/config/event.ts          countdown targets + event text  ← edit dates here
src/lib/media.ts             shared allowed file types
src/lib/uploadEngine.ts      browser upload queue (concurrency, multipart, retry, polling)
src/components/*             Hero, Countdown, UploadSection, QrSection, Footer, Particles
src/server/*                 shared backend logic (storage, telegram, queue, guards, delivery)
src/app/api/**               serverless adapters (Netlify Functions / Vercel Functions)
netlify.toml, vercel.json    platform configuration
```
