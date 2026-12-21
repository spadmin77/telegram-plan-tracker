# Plan Tracker — Telegram Mini App (with Bot Approval & Permission Matrix)

Mobile-first Telegram Mini App originally seeded from **`Karoora bara 2019 beriyaansii.xlsx`** (*Waldaa Guutuu Wangeelaa Buraayyuuttii — Karoora Waggaa 2019 garee Beriyaansii*), now ready for **anyone you approve through your Telegram Bot**.

The original Excel file in this folder is preserved untouched.

## How Bot Approval Works

1. Someone sends `/start` to your Telegram bot (or opens the Mini App / Telegram Login).
2. Unless they are already approved (or in `SUPERADMIN_IDS`), they are placed in **Pending Approval** status and see **zero plan data**.
3. Your Telegram bot immediately sends **you** (and any approved admins) a message with inline buttons:
   - **✅ Approve (Own Plan)** — gives the user their **own isolated workspace** where they can customize Team Name / Organization / Year / Currency, add activities, track budget, and import/export their own `.xlsx` / `.csv` files.
   - **👥 Approve (Shared)** — adds the user to the shared team plan (`ws-beriyaansii`), controlled by the **Permission Matrix**.
   - **🚫 Block** — denies access and revokes any active session immediately.
4. You can also manage approvals & roles anytime from:
   - **Telegram bot commands**: `/pending`, `/users`, `/approve <telegramId> [own|shared]`, `/block <telegramId>`
   - **In-app Permission Matrix tab**: toggle global **Require bot approval**, review pending requests, switch users between **Own Plan** and **Shared Plan**, change roles (`superadmin` only), and toggle the 12 feature permissions.

## Roles

- **`superadmin`**: Full access to all 12 features, manages roles (`user` ↔ `admin` ↔ `superadmin`), bot approval queue, and Permission Matrix.
- **`admin`**: Full access to all 12 features, manages bot approval queue, user workspaces, and Permission Matrix for shared-plan users.
- **`user` (Own Plan)**: Full access to their **own private plan workspace** only — cannot view the shared team plan or other users' plans, and cannot open Permission Matrix.
- **`user` (Shared Plan)**: Accesses only the features enabled in the **Permission Matrix**.

## Run & Deploy

```powershell
npm install
npm run build
```

### Production (single process: API + UI + Telegram Bot)
1. Get `BOT_TOKEN` and `BOT_USERNAME` from `@BotFather`.
2. Run `/setdomain` in `@BotFather` for your HTTPS domain (required for the browser Telegram Login Widget).
3. Start the server:
   ```powershell
   $env:BOT_TOKEN="YOUR_BOT_TOKEN"
   $env:BOT_USERNAME="your_bot_username"
   $env:WEBAPP_URL="https://your-deployed-url.example.com"
   $env:SUPERADMIN_IDS="YOUR_TELEGRAM_NUMERIC_ID"
   npm start
   ```
   *(If `SUPERADMIN_IDS` is empty, the first real Telegram user who runs `/start` or signs in becomes `superadmin`.)*

### Local Testing (no `BOT_TOKEN`)
```powershell
$env:ALLOW_DEV_LOGIN="true"
npm start
```
Then open `http://localhost:3001/` — includes `Superadmin`, `Admin`, `User`, and `New User (Pending)` quick buttons (automatically disabled whenever `BOT_TOKEN` is set).
