# CM KAMAL AI PORTAL MONITOR

Automated 24/7 availability monitoring, AI status classification, mobile push/email/Telegram alerting, and privacy-first manual application assistance for the Uttar Pradesh CM KAMAL portal (`https://cmkamal.up.gov.in/`).

---

## Architecture Overview

```text
cm-kamal-portal-monitor/
├── .github/workflows/
│   ├── monitor.yml          # Free 10-minute GitHub Actions background monitor
│   └── deploy.yml           # Automatic GitHub Pages PWA deployment
├── monitor/
│   ├── models.py            # Typed records, defaults, IST/UTC timestamps
│   ├── classifier.py        # HTTP/CloudFront/overload/DNS/timeout + RED/ORANGE/YELLOW/GREEN AI classifier
│   ├── navigator.py         # Polite public-navigation-only portal crawler (never guesses hidden URLs)
│   ├── notifier.py          # VAPID Web Push, SMTP Email, and Telegram Bot alert dispatcher
│   ├── storage.py           # GitHub JSON persistence + optional Supabase Free Tier mirror
│   ├── run_check.py         # CLI entry point for GitHub Actions & manual/mock runs
│   └── server.py            # Local Python REST API for development & manual checks
├── public/
│   ├── manifest.webmanifest # Android PWA manifest (Add to Home Screen)
│   ├── sw.js                # Service Worker (offline cache + background Web Push + notification click)
│   ├── icons/               # 192x192, 512x512, and Apple Touch PNG icons
│   └── data/                # Live JSON logs (latest.json, history.json, notifications.json, config.json)
├── src/                     # Mobile-first React + TypeScript + Tailwind CSS PWA
├── supabase/schema.sql      # Optional Supabase Free Tier Postgres schema + RLS policies
└── tests/                   # Pytest backend suite & Vitest frontend unit tests
```

---

## Key Features Implemented

1. **Automated 10-Minute Cloud Monitoring (`monitor.yml`)**
   - Runs independently in GitHub Actions (`*/10 * * * *`) even when your laptop and phone are turned off.
   - Detects HTTP response codes (`200, 301, 302, 403, 404, 429, 500, 502, 503, 504`), Amazon CloudFront/WAF blocks (`X-Cache: Error from cloudfront` & body markers), server overload/maintenance pages (including soft-200 error pages), connection timeouts, and DNS failures.
   - Records exact UTC & IST timestamps and response time in milliseconds.

2. **Public Navigation Discovery (`monitor/navigator.py`)**
   - Inspects the Official Homepage, Applicant Registration Page, Application Form Page, and Application Status Page.
   - Discovers sub-page URLs strictly from official homepage navigation links—never guesses hidden URLs and respects government portal rate limits.

3. **Smart AI Status Classification (`monitor/classifier.py`)**
   - **RED**: Website inaccessible (DNS failure, timeout, HTTP 403 CloudFront block, 5xx, etc.).
   - **ORANGE**: Website loading slowly (>4,000 ms) or showing partial sub-page/overload errors.
   - **YELLOW**: Homepage working cleanly, but registration or application form is not yet accessible.
   - **GREEN**: Application form accessible with no server errors and ready for manual use.

4. **Instant Multi-Channel Alerts (`monitor/notifier.py`)**
   - Fires on 5 state transitions: Website becomes accessible, Registration opens, **Application form becomes accessible (Priority)**, Website crashes again, and Status page becomes available.
   - Supports **Browser Web Push (VAPID)**, **Email (free Gmail SMTP App Password)**, and **Telegram Bot API**.

5. **Manual Application Assistant & Strict Privacy**
   - Guides you step-by-step with a readiness checklist.
   - **Never stores Aadhaar numbers or OTPs**, **never bypasses CAPTCHA**, and **never auto-submits**.

---

## Free Deployment Instructions (GitHub Pages + GitHub Actions — \$0/month)

### Step 1: Create & Push GitHub Repository
```bash
git init
git add .
git commit -m "Initial commit: CM KAMAL AI Portal Monitor"
git branch -M main
git remote add origin https://github.com/<YOUR_USERNAME>/cm-kamal-portal-monitor.git
git push -u origin main
```

### Step 2: Enable GitHub Pages & Actions Write Permissions
1. In your GitHub repo, open **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Open **Settings → Actions → General → Workflow permissions**:
   - Select **Read and write permissions** so `monitor.yml` can commit updated monitoring logs to `public/data/`.

### Step 3: Configure Environment Variables / GitHub Secrets
Open **Settings → Secrets and variables → Actions → New repository secret** and add whichever free alert channels you want:

#### A. Telegram Mobile Alerts (Recommended — 100% Free & Instant)
1. Open Telegram, message `@BotFather`, run `/newbot`, and copy your `TELEGRAM_BOT_TOKEN`.
2. Message `@userinfobot` (or your bot + `getUpdates`) to get your numeric `TELEGRAM_CHAT_ID`.
3. Add GitHub Secrets:
   - `TELEGRAM_BOT_TOKEN`
   - `TELEGRAM_CHAT_ID`

#### B. Email Alerts (Free via Gmail App Password)
1. Enable 2-Step Verification on your Google Account and create an **App Password** under Security.
2. Add GitHub Secrets:
   - `SMTP_HOST`: `smtp.gmail.com`
   - `SMTP_PORT`: `465`
   - `SMTP_USER`: `your-gmail@gmail.com`
   - `SMTP_PASSWORD`: `your-16-char-app-password`
   - `ALERT_EMAIL_TO`: `your-alert-email@gmail.com`

#### C. Android Browser Background Web Push (VAPID)
1. Generate free VAPID keys once on your computer:
   ```bash
   npx web-push generate-vapid-keys
   ```
2. Add GitHub Secrets:
   - `VAPID_PUBLIC_KEY`
   - `VAPID_PRIVATE_KEY`
   - `VAPID_SUBJECT`: `mailto:your-email@gmail.com`
3. Open your deployed PWA on Android Chrome → **Settings → Android / Web Push**, paste `VAPID_PUBLIC_KEY`, tap **Enable Push on This Device**, then either:
   - Tap **Copy Push Subscription JSON** and save it as GitHub Secret `PUSH_SUBSCRIPTION_JSON`, **OR**
   - Connect Supabase Free Tier so your device subscription syncs automatically.

#### D. Optional: Supabase Free Tier Sync
1. Create a free Supabase project and run [`supabase/schema.sql`](supabase/schema.sql) in the SQL Editor.
2. Add GitHub Secrets:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
3. Enter `SUPABASE_URL` and `SUPABASE_ANON_KEY` in the dashboard **Admin Settings → Cloud Sync**.

---

## Android Mobile PWA & Notification Setup

1. Open your GitHub Pages URL (`https://<YOUR_USERNAME>.github.io/cm-kamal-portal-monitor/`) in **Chrome on Android**.
2. Tap the **Install App** button in the top bar (or Chrome menu **⋮ → Add to Home screen / Install app**).
3. Launch the installed app from your Home Screen, go to **Settings**, enable notifications, and verify with **Alerts → Send Test Notification**.
4. Also enable Telegram notifications for guaranteed wake-up alerts even if Android aggressive battery optimization restricts background browser processes.

---

## Local Development & Verification

```bash
# 1. Install Python & Node dependencies
pip install -r requirements.txt
npm install

# 2. Run automated tests
python -m pytest -v
npm run test
npm run build

# 3. Start local API server + frontend dashboard (in two terminals)
python -m monitor.server
npm run dev
```
