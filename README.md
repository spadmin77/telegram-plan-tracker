# Plan Tracker — Telegram Mini App (Vercel Serverless + Upstash Redis + Bot Approval)

Mobile-first Telegram Mini App with verified **Telegram Login**, **Telegram Bot approval workflow**, **isolated user workspaces**, and a **Permission Matrix** RBAC system. Runs seamlessly **100% on Vercel** (with Upstash Redis + Telegram Webhook) or locally as a single Node.js server (`server/index.mjs`).

## Vercel Setup (100% Serverless, Free Tier)

1. **Attach Upstash Redis on Vercel**:
   - Open your Vercel project → **Storage** (or **Marketplace**) → add **Upstash Redis** (free tier).
   - Vercel automatically injects `KV_REST_API_URL` and `KV_REST_API_TOKEN` (the app also accepts `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`).
2. **Add Environment Variables in Vercel** (Settings → Environment Variables):
   - `BOT_TOKEN` — token from `@BotFather`
   - `BOT_USERNAME` — bot username **without `@`** (e.g., `plan_trackerbot`)
   - `WEBAPP_URL` — your Vercel HTTPS URL (e.g., `https://siawa-plan-tracker.vercel.app`)
   - `SUPERADMIN_IDS` — optional comma-separated numeric Telegram user IDs (if empty, the first real Telegram user becomes `superadmin`)
   - `ALLOW_DEV_LOGIN` — `false` (auto-disabled whenever `BOT_TOKEN` is set)
3. **Redeploy**, then verify `https://<your-app>.vercel.app/api/health` returns:
   `{"ok":true,"storage":"redis","botConfigured":true,"telegramLoginEnabled":true}`
4. **Register the Telegram Webhook & Menu Button** (one command locally with `.env` filled, or `POST /api/admin/telegram/sync` as `superadmin`):
   ```powershell
   npm run webhook:setup
   ```
5. **Enable the Browser Login Widget** in `@BotFather`:
   - Run `/setdomain` → choose your bot → enter `<your-app>.vercel.app`.

## Bot Approval Workflow & Roles

1. New user sends `/start` to your bot or opens the Mini App / Telegram Login.
2. They enter **Pending Approval** (zero plan data exposed; API returns `403 APPROVAL_REQUIRED`).
3. Admins/Superadmin receive inline Telegram buttons:
   - **✅ Approve (Own Plan)** — isolated personal workspace (`ws-<telegramId>`), full plan setup + activities + Excel/CSV template import/export.
   - **👥 Approve (Shared)** — joins the shared workspace (`ws-shared`), where only subscriber `admin` / `superadmin` can create/edit/delete/import/reset plans and activities; standard `user` members only receive the configurable permissions enabled in the **Permission Matrix**.
   - **🚫 Block** — denies access and immediately revokes active sessions.
4. Bot commands for admins: `/pending`, `/users`, `/approve <telegramId> [own|shared]`, `/block <telegramId>`.

## Import Template

Every new workspace starts **completely blank** with no pre-loaded data. Admins / superadmins (and own-workspace owners) can:
- Configure **Plan Settings** (Team Name, Organization, Plan Title, Year, Currency).
- Download **Template (.xlsx)** (blank `Activities` sheet + `Instructions` guide sheet) or **Template (.csv)**.
- Fill in rows and upload via **Import Excel / CSV** (supports `No`, `Activity`, `Quantity`, `Planned Cost`, `Completed`, `Actual Cost`, `Category`, `Quarter`, `Notes`).

## Local Run

```powershell
npm install
npm run build
npm start
```
*(When Redis env vars are not set locally, data persists to `server/data/db.json` and the bot uses long-polling. Do not run local polling at the same time as a Vercel webhook.)*
