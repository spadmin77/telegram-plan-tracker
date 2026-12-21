import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deriveWebhookSecret } from '../server/app.mjs';
import { createBotService } from '../server/bot.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

function loadDotEnv() {
  const envPath = path.join(ROOT_DIR, '.env');
  if (!fs.existsSync(envPath)) return;
  for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}

loadDotEnv();

const botToken = (process.env.BOT_TOKEN || '').trim();
const webAppUrl = (process.env.WEBAPP_URL || '').trim().replace(/\/+$/, '');

if (!botToken || !webAppUrl || !webAppUrl.startsWith('https://') || /example\.com/i.test(webAppUrl)) {
  console.error(
    'Set BOT_TOKEN and a real HTTPS WEBAPP_URL (not example.com) in .env or environment variables.'
  );
  process.exit(1);
}

const webhookSecret = deriveWebhookSecret(process.env);
const webhookUrl = `${webAppUrl}/api/telegram/webhook`;

const bot = createBotService({
  botToken,
  webAppUrl,
  superadminIds: new Set(),
  getDb: async () => ({ users: [] }),
  upsertTelegramUser: () => {},
  setUserApproval: async () => null,
  persist: async () => {},
});

const result = await bot.configureBot({ webhookUrl, webhookSecret });
console.log('Telegram Bot webhook configured:', {
  webhookUrl,
  menuButtonSet: result.menuButtonSet,
  webhookSet: result.webhookSet,
});
