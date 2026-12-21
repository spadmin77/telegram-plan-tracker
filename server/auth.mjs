import crypto from 'node:crypto';

const MAX_AUTH_AGE_SECONDS = 86400; // 24 hours

function safeHexEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (!/^[a-f0-9]+$/i.test(a) || !/^[a-f0-9]+$/i.test(b)) return false;
  const bufA = Buffer.from(a.toLowerCase(), 'hex');
  const bufB = Buffer.from(b.toLowerCase(), 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isFreshAuthDate(authDateRaw) {
  const authDate = Number(authDateRaw);
  if (!Number.isFinite(authDate) || authDate <= 0) return false;
  const nowSec = Math.floor(Date.now() / 1000);
  // Allow slight clock skew up to 60s in the future
  return authDate <= nowSec + 60 && nowSec - authDate <= MAX_AUTH_AGE_SECONDS;
}

/**
 * Verifies Telegram Mini App `window.Telegram.WebApp.initData`
 * Spec: https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */
export function verifyTelegramWebAppInitData(initData, botToken) {
  if (!initData || typeof initData !== 'string' || !botToken) {
    return { ok: false, error: 'Missing initData or bot token' };
  }

  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return { ok: false, error: 'Missing hash in initData' };
  params.delete('hash');

  const pairs = [];
  for (const [key, value] of params.entries()) {
    pairs.push(`${key}=${value}`);
  }
  pairs.sort((a, b) => a.localeCompare(b));
  const dataCheckString = pairs.join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computedHash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  if (!safeHexEqual(computedHash, hash)) {
    return { ok: false, error: 'Invalid Telegram WebApp signature' };
  }

  if (!isFreshAuthDate(params.get('auth_date'))) {
    return { ok: false, error: 'Telegram session expired. Please reopen the Mini App.' };
  }

  const rawUser = params.get('user');
  if (!rawUser) return { ok: false, error: 'Missing user payload in initData' };

  try {
    const user = JSON.parse(rawUser);
    if (!user || !Number.isFinite(Number(user.id)) || !user.first_name) {
      return { ok: false, error: 'Invalid Telegram user data' };
    }
    return {
      ok: true,
      user: {
        telegramId: String(user.id),
        firstName: String(user.first_name),
        lastName: user.last_name ? String(user.last_name) : '',
        username: user.username ? String(user.username) : '',
        photoUrl: user.photo_url ? String(user.photo_url) : '',
      },
    };
  } catch {
    return { ok: false, error: 'Malformed user JSON in initData' };
  }
}

/**
 * Verifies Telegram Login Widget payload
 * Spec: https://core.telegram.org/widgets/login#checking-authorization
 */
export function verifyTelegramWidgetAuth(payload, botToken) {
  if (!payload || typeof payload !== 'object' || !botToken) {
    return { ok: false, error: 'Missing auth payload or bot token' };
  }

  const hash = payload.hash;
  if (typeof hash !== 'string' || !hash) {
    return { ok: false, error: 'Missing hash in login payload' };
  }

  const allowedKeys = ['id', 'first_name', 'last_name', 'username', 'photo_url', 'auth_date'];
  const pairs = [];
  for (const key of allowedKeys) {
    const val = payload[key];
    if (val !== undefined && val !== null && val !== '') {
      pairs.push(`${key}=${String(val)}`);
    }
  }
  pairs.sort((a, b) => a.localeCompare(b));
  const dataCheckString = pairs.join('\n');

  const secretKey = crypto.createHash('sha256').update(botToken).digest();
  const computedHash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  if (!safeHexEqual(computedHash, hash)) {
    return { ok: false, error: 'Invalid Telegram Login Widget signature' };
  }

  if (!isFreshAuthDate(payload.auth_date)) {
    return { ok: false, error: 'Telegram login expired. Please sign in again.' };
  }

  if (!Number.isFinite(Number(payload.id)) || !payload.first_name) {
    return { ok: false, error: 'Invalid Telegram user fields' };
  }

  return {
    ok: true,
    user: {
      telegramId: String(payload.id),
      firstName: String(payload.first_name),
      lastName: payload.last_name ? String(payload.last_name) : '',
      username: payload.username ? String(payload.username) : '',
      photoUrl: payload.photo_url ? String(payload.photo_url) : '',
    },
  };
}

export function createSessionToken() {
  const token = crypto.randomBytes(32).toString('hex');
  return {
    token,
    tokenHash: hashSessionToken(token),
  };
}

export function hashSessionToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}
