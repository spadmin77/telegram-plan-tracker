# Plan Tracker — Telegram Mini App (Multi-Plan, Two-Tier Approvals, Vercel + Redis)

Mobile-first Telegram Mini App with verified **Telegram Login**, **two-tier approval workflow** (App Owner → Plan Creators; Plan Creator/Admins → Plan Members), **private invite codes & deep links**, **multi-plan switcher**, and a plan-scoped **Permission Matrix**. Runs **100% on Vercel** (with Redis + Telegram Webhook) or locally via `server/index.mjs`.

## Vercel Setup

1. **Attach Redis on Vercel**:
   - Vercel Project → **Storage** (or **Marketplace**) → attach Redis (`REDIS_URL` TCP or Upstash REST `KV_REST_API_URL` / `KV_REST_API_TOKEN` / `UPSTASH_REDIS_REST_*`).
2. **Environment Variables** (Settings → Environment Variables):
   - `BOT_TOKEN` — token from `@BotFather`
   - `BOT_USERNAME` — bot username **without `@`** (e.g. `plan_trackerbot`)
   - `WEBAPP_URL` — your Vercel HTTPS URL (e.g. `https://siawa-plan-tracker.vercel.app`)
   - `SUPERADMIN_IDS` — optional comma-separated numeric Telegram user IDs (if empty, the first real Telegram user becomes the app owner)
   - `ALLOW_DEV_LOGIN` — `false` (auto-disabled whenever `BOT_TOKEN` is set)
3. **Verify Health**:
   - `GET https://<your-app>.vercel.app/api/health` → `{"ok":true,"storage":"redis-tcp","storageConnected":true,...}` (or `"storage":"redis"` for REST).
4. **Register Webhook, Commands & Menu Button**:
   ```powershell
   npm run webhook:setup
   ```
5. **Browser Login Widget**:
   - In `@BotFather`, run `/setdomain` → choose your bot → `<your-app>.vercel.app`.

## Two-Tier Approval & Multi-Plan Flow

1. **App Owner (`isSuperadmin`) → Plan Creators**:
   - New users start in the compact **Get Started** hub with zero access to other plans.
   - To create plans, a user taps **Request to Create a Plan** (or sends `/requestplan` in the bot).
   - The app owner approves/revokes **Plan Creator** access once — via inline Telegram Bot buttons (`creator:app` / `creator:rev`), `/approvecreator <id>` / `/revokecreator <id>`, or the **Plan Creators (App Owner)** card inside the **Matrix** tab.
   - Revoking stops new plan creation while leaving existing plans intact.
2. **Private Invite Codes & Deep Links**:
   - Every plan gets a unique 8-character invite code (e.g. `K7M9-P2QX`) and Telegram deep link (`https://t.me/<bot>?start=join_<CODE>`), rotatable anytime.
   - No public directory of plans exists. Invalid codes return `404` without leaking plan names.
3. **Plan Creator (`owner`) & Plan Admins (`admin`) → Plan Members**:
   - When someone requests to join via invite code or deep link, **only that plan's `owner` and `admin`s** receive inline Approve/Reject buttons (never the global app owner unless they belong to that plan).
   - Approved users enter as `member` (view-only defaults, configurable across 7 user-level permissions in the **Permission Matrix**; the 5 admin-only actions — `create_activity`, `edit_activity`, `delete_activity`, `import_data`, `reset_plan` — remain locked to `owner` and `admin`).
   - Only a plan's `owner` can promote/demote `member` ↔ `admin`.
4. **Multi-Plan Switcher**:
   - Users can own and/or join multiple plans and switch anytime via the header plan switcher.

## Bot Commands

- `/start [join_<CODE>]` — open Mini App or request to join a plan by invite link
- `/requestplan` — request one-time Plan Creator approval from the app owner
- `/pending` — view pending Creator requests (app owner) and join requests for plans you own/admin
- `/invite` — show invite code and shareable link for plans you own/admin
- `/approvecreator <telegramId>` / `/revokecreator <telegramId>` — app owner only
- `/approve <planId> <telegramId>` — approve a join request for a plan you own/admin

## Import Template

Every new plan starts **blank** with no pre-loaded data. Plan owners and admins can download **Template (.xlsx)** (with `Instructions` sheet) or **Template (.csv)**, fill rows, and upload via **Import Excel / CSV**.

## Local Run

```powershell
npm install
npm run build
npm start
```
*(Without Redis env vars locally, data persists to `server/data/db.json` and the bot uses long-polling. Do not run local polling while a Vercel webhook is active.)*
