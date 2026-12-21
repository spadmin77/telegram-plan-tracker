/**
 * The Telegram Bot poller (with inline Approve/Block buttons, /pending, /users,
 * /approve, /block commands, and Mini App sendData support) now runs directly
 * inside server/index.mjs so the Bot and API share one consistent database.
 */
if (!process.env.BOT_TOKEN) {
  console.error(
    'Missing BOT_TOKEN.\n' +
      'Example (PowerShell):\n' +
      '  $env:BOT_TOKEN="123456:ABC..."\n' +
      '  $env:BOT_USERNAME="your_bot_username"\n' +
      '  $env:WEBAPP_URL="https://your-app.example.com"\n' +
      '  $env:SUPERADMIN_IDS="YOUR_TELEGRAM_ID"\n' +
      '  npm run bot'
  );
  process.exit(1);
}

if (process.env.WEBAPP_URL && !process.env.WEBAPP_URL.startsWith('https://')) {
  console.error('WEBAPP_URL must start with https:// (required by Telegram Mini Apps).');
  process.exit(1);
}

await import('../server/index.mjs');
