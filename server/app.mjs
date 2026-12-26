import crypto from 'node:crypto';
import {
  createSessionToken,
  hashSessionToken,
  verifyTelegramWebAppInitData,
  verifyTelegramWidgetAuth,
} from './auth.mjs';
import { createBotService } from './bot.mjs';
import {
  ADMIN_ONLY_PERMISSIONS,
  ALL_PERMISSIONS,
  PLAN_ROLE_RANK,
  USER_CONFIGURABLE_PERMISSIONS,
  createBlankPlan,
  generateInviteCode,
  hasPlanPermission,
  isPlanAdmin,
  isPlanOwner,
  isValidCreatorStatus,
  isValidMemberStatus,
  isValidPlanRole,
  normalizeInviteCode,
  sanitizeUserPermissions,
} from './permissions.mjs';
import {
  countPendingForUserPlans,
  createStore,
  formatPlanForMember,
  formatPlanMember,
  formatPlanSummary,
  formatPublicUser,
} from './store.mjs';

const SESSION_COOKIE = 'ber_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_BODY_BYTES = 2 * 1024 * 1024;

const VALID_CATEGORIES = new Set([
  'worship',
  'prayer',
  'training',
  'media',
  'charity',
  'fellowship',
  'contribution',
  'other',
]);

const VALID_QUARTERS = new Set(['', 'Q1', 'Q2', 'Q3', 'Q4']);

export function deriveWebhookSecret(env = process.env) {
  const explicit = (env.TELEGRAM_WEBHOOK_SECRET || '').trim();
  if (explicit) return explicit;
  const botToken = (env.BOT_TOKEN || '').trim();
  if (!botToken) return '';
  return crypto
    .createHmac('sha256', botToken)
    .update('plan-tracker-webhook-secret-v1')
    .digest('hex')
    .slice(0, 32);
}

function safeEqualText(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    ...extraHeaders,
  });
  res.end(body);
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(rawVal);
    } catch {
      // Ignore malformed percent-encoded cookie values
    }
  }
  return out;
}

const rateBuckets = new Map();
function checkRateLimit(key, maxHits = 30, windowMs = 60_000) {
  const now = Date.now();
  // Periodic pruning to avoid unbounded memory growth in warm instances
  if (rateBuckets.size > 2000) {
    for (const [k, v] of rateBuckets) {
      if (v.resetAt <= now) rateBuckets.delete(k);
    }
  }
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxHits) return false;
  bucket.count += 1;
  return true;
}

function getClientIp(req) {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || req.socket?.remoteAddress || 'unknown';
}

function extractSessionToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const cookies = parseCookies(req);
  return cookies[SESSION_COOKIE] || null;
}

function extractRequestedPlanId(req) {
  const header = req.headers['x-plan-id'];
  if (typeof header === 'string' && header.trim()) return header.trim();
  try {
    const urlObj = new URL(req.url || '/', 'http://localhost');
    const q = urlObj.searchParams.get('planId');
    if (q && q.trim()) return q.trim();
  } catch {
    // ignore
  }
  return '';
}

function buildCookieHeader(req, token, maxAgeSeconds) {
  const isHttps =
    req.headers['x-forwarded-proto'] === 'https' || Boolean(req.socket?.encrypted);
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

function readJsonBody(req) {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      if (!req.body) return Promise.resolve({});
      try {
        return Promise.resolve(JSON.parse(req.body));
      } catch {
        return Promise.reject(new Error('Invalid JSON body'));
      }
    }
    if (Buffer.isBuffer(req.body)) {
      if (!req.body.length) return Promise.resolve({});
      try {
        return Promise.resolve(JSON.parse(req.body.toString('utf8')));
      } catch {
        return Promise.reject(new Error('Invalid JSON body'));
      }
    }
    if (typeof req.body === 'object' && req.body !== null) {
      return Promise.resolve(req.body);
    }
  }

  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function sanitizeActivityInput(input, fallbackOrder) {
  const title = String(input?.title ?? '').trim();
  if (!title) return { error: 'Activity title is required' };
  if (title.length > 200) return { error: 'Activity title is too long' };

  const qtyRaw = Number(input?.quantity);
  if (!Number.isFinite(qtyRaw) || qtyRaw < 1 || qtyRaw > 10000) {
    return { error: 'Quantity must be between 1 and 10,000' };
  }
  const quantity = Math.round(qtyRaw);

  const doneRaw = Number(input?.completedCount ?? 0);
  const completedCount = Number.isFinite(doneRaw)
    ? Math.min(quantity, Math.max(0, Math.round(doneRaw)))
    : 0;

  let plannedCost = null;
  if (input?.plannedCost !== null && input?.plannedCost !== undefined && input?.plannedCost !== '') {
    const num = Number(input.plannedCost);
    if (!Number.isFinite(num) || num < 0) return { error: 'Planned cost must be non-negative' };
    plannedCost = Math.round(num);
  }

  let actualCost = null;
  if (input?.actualCost !== null && input?.actualCost !== undefined && input?.actualCost !== '') {
    const num = Number(input.actualCost);
    if (!Number.isFinite(num) || num < 0) return { error: 'Actual cost must be non-negative' };
    actualCost = Math.round(num);
  }

  let contributionAmount = null;
  if (input?.contributionAmount !== null && input?.contributionAmount !== undefined && input?.contributionAmount !== '') {
    const num = Number(input.contributionAmount);
    if (!Number.isFinite(num) || num < 0) return { error: 'Contribution amount must be non-negative' };
    contributionAmount = num > 0 ? Math.round(num) : null;
  }

  const category = VALID_CATEGORIES.has(input?.category) ? input.category : 'other';
  const quarter = VALID_QUARTERS.has(input?.quarter) ? input.quarter : '';
  const notes = String(input?.notes ?? '').trim().slice(0, 1000);
  const orderRaw = Number(input?.order ?? fallbackOrder);
  const order = Number.isFinite(orderRaw) && orderRaw > 0 ? Math.round(orderRaw) : fallbackOrder;
  const titleEn = input?.titleEn ? String(input.titleEn).trim().slice(0, 200) : undefined;
  const attendanceEnabled = Boolean(input?.attendanceEnabled);
  const attendanceMode = category === 'contribution' ? 'contribution' : 'attendance';
  const attendanceRecords =
    input?.attendanceRecords && typeof input.attendanceRecords === 'object'
      ? input.attendanceRecords
      : undefined;
  const rawActivityDate = String(input?.activityDate || '').trim();
  const activityDate = /^\d{4}-\d{2}-\d{2}$/.test(rawActivityDate)
    ? rawActivityDate
    : new Date().toISOString().slice(0, 10);
  const completedDates = Array.isArray(input?.completedDates)
    ? input.completedDates
        .filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))
        .slice(0, 366)
    : undefined;

  return {
    activity: {
      id:
        typeof input?.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(input.id)
          ? input.id
          : `act-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      order,
      title,
      ...(titleEn ? { titleEn } : {}),
      quantity,
      completedCount,
      plannedCost,
      actualCost,
      category,
      notes,
      quarter,
      activityDate,
      ...(completedDates && completedDates.length > 0 ? { completedDates } : {}),
      attendanceEnabled,
      attendanceMode,
      ...(contributionAmount !== null ? { contributionAmount } : {}),
      ...(attendanceRecords ? { attendanceRecords } : {}),
    },
  };
}

function countFilledAttendanceSessions(activity) {
  const recs = activity?.attendanceRecords;
  if (!recs || typeof recs !== 'object') return 0;
  let filled = 0;
  for (const entries of Object.values(recs)) {
    if (entries && typeof entries === 'object' && Object.keys(entries).length > 0) {
      filled++;
    }
  }
  return Math.min(activity.quantity || 0, filled);
}

function getEatDateInfo(nowMs = Date.now()) {
  const eat = new Date(nowMs + 3 * 60 * 60 * 1000);
  const y = eat.getUTCFullYear();
  const m = eat.getUTCMonth() + 1;
  const d = eat.getUTCDate();
  const ymd = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const tomorrow = new Date(Date.UTC(y, m - 1, d + 1));
  const tomorrowDay = tomorrow.getUTCDate();
  return { ymd, day: d, tomorrowDay };
}

function shouldSendContributionReminderToday(reminder, eatInfo) {
  if (!reminder?.enabled) return false;
  if (reminder.lastSentDate === eatInfo.ymd) return false;
  if (reminder.customDate && reminder.customDate === eatInfo.ymd) return true;
  if (reminder.collectionDay && eatInfo.tomorrowDay === Number(reminder.collectionDay)) return true;
  return false;
}

const VALID_ATTENDANCE_STATUSES = new Set(['present', 'absent', 'excused', 'paid', 'unpaid']);

export function createApiApp({ env = process.env, fetchImpl = fetch } = {}) {
  const botToken = (env.BOT_TOKEN || '').trim();
  const botUsername = (env.BOT_USERNAME || '').trim().replace(/^@/, '');
  const webAppUrl = (env.WEBAPP_URL || '').trim().replace(/\/+$/, '');
  const allowDevLogin = env.ALLOW_DEV_LOGIN === 'true' && !botToken;
  const webhookSecret = deriveWebhookSecret(env);
  const superadminIds = new Set(
    (env.SUPERADMIN_IDS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );

  const store = createStore({ env, fetchImpl });

  async function persist(db) {
    await store.save(db);
  }

  function upsertTelegramUser(db, profile, opts = {}) {
    const now = new Date().toISOString();
    let user = db.users.find((u) => u.telegramId === profile.telegramId);
    const isEnvSuperadmin = superadminIds.has(profile.telegramId);
    const isDevAccount = Boolean(opts.isDevAccount);

    if (!user) {
      const hasRealSuperadmin = db.users.some((u) => u.isSuperadmin && !u.isDevAccount);
      const isSuperadmin = Boolean(
        opts.isSuperadmin ||
          isEnvSuperadmin ||
          (!hasRealSuperadmin && superadminIds.size === 0 && !isDevAccount)
      );
      const creatorStatus = isSuperadmin
        ? 'approved'
        : isValidCreatorStatus(opts.creatorStatus)
          ? opts.creatorStatus
          : 'none';

      user = {
        telegramId: String(profile.telegramId),
        firstName: String(profile.firstName || 'User'),
        lastName: String(profile.lastName || ''),
        username: String(profile.username || ''),
        photoUrl: String(profile.photoUrl || ''),
        isSuperadmin,
        creatorStatus,
        creatorRequestedAt: creatorStatus === 'pending' ? now : null,
        creatorApprovedAt: creatorStatus === 'approved' ? now : null,
        creatorApprovedBy: creatorStatus === 'approved' ? 'system' : null,
        lastCreatorNotifiedAt: 0,
        isDevAccount,
        createdAt: now,
        lastLoginAt: now,
      };
      db.users.push(user);
    } else {
      user.firstName = String(profile.firstName || user.firstName);
      user.lastName = String(profile.lastName || '');
      user.username = String(profile.username || '');
      user.photoUrl = String(profile.photoUrl || user.photoUrl || '');
      user.lastLoginAt = now;
      if (isEnvSuperadmin) {
        user.isSuperadmin = true;
        user.creatorStatus = 'approved';
      } else if (isDevAccount) {
        if (typeof opts.isSuperadmin === 'boolean') user.isSuperadmin = opts.isSuperadmin;
        if (isValidCreatorStatus(opts.creatorStatus)) user.creatorStatus = opts.creatorStatus;
      }
    }

    return user;
  }

  async function setCreatorStatus(db, targetId, nextStatus, actorId) {
    const target = db.users.find((u) => u.telegramId === targetId);
    if (!target) return null;
    if (!isValidCreatorStatus(nextStatus)) return null;
    if (target.isSuperadmin && nextStatus !== 'approved') return target;

    const now = new Date().toISOString();
    target.creatorStatus = nextStatus;
    if (nextStatus === 'approved') {
      target.creatorApprovedAt = now;
      target.creatorApprovedBy = actorId || 'superadmin';
    } else if (nextStatus === 'pending') {
      target.creatorRequestedAt = target.creatorRequestedAt || now;
    }

    await persist(db);
    return target;
  }

  function findPlanByInviteCode(db, rawCode) {
    const code = normalizeInviteCode(rawCode);
    if (!code || code.length < 8) return null;
    return Object.values(db.plans).find((p) => normalizeInviteCode(p.inviteCode) === code) || null;
  }

  async function requestJoinByInviteCode(db, user, rawCode) {
    const plan = findPlanByInviteCode(db, rawCode);
    if (!plan) {
      return { error: 'Invalid invite code. Check the code and try again.' };
    }

    let membership = db.memberships.find((m) => m.planId === plan.id && m.userId === user.telegramId);
    if (membership) {
      return { plan, membership, existing: true };
    }

    // Auto-approve members who are already in the plan's linked Telegram group/channel
    const isLinkedMember = plan.linkedChatId
      ? await botService.isTelegramChatMember(plan.linkedChatId, user.telegramId)
      : false;
    const now = new Date().toISOString();

    membership = {
      planId: plan.id,
      userId: user.telegramId,
      role: 'member',
      status: isLinkedMember ? 'approved' : 'pending',
      customPermissions: null,
      requestedAt: now,
      approvedAt: isLinkedMember ? now : null,
      approvedBy: isLinkedMember ? 'linked-chat-auto' : null,
      lastNotifiedAt: 0,
    };
    db.memberships.push(membership);
    await persist(db);
    if (isLinkedMember && String(plan.urgentAnnouncement || '').trim()) {
      await botService.notifyUserMembershipChanged(plan, membership);
    }
    return { plan, membership, existing: false, autoApproved: isLinkedMember };
  }

  async function setPlanMemberStatus(db, planId, targetUserId, nextStatus, actorId) {
    if (!isValidMemberStatus(nextStatus)) return null;
    const membership = db.memberships.find((m) => m.planId === planId && m.userId === targetUserId);
    if (!membership) return null;
    if (membership.role === 'owner' && nextStatus !== 'approved') {
      return null; // Cannot block/reject the plan creator
    }

    membership.status = nextStatus;
    if (nextStatus === 'approved') {
      membership.approvedAt = new Date().toISOString();
      membership.approvedBy = actorId || 'admin';
    }
    await persist(db);
    return membership;
  }

  function listUserPlansPayload(db, userId) {
    const memberships = db.memberships.filter((m) => m.userId === userId);
    const approved = [];
    const requests = [];
    for (const m of memberships) {
      const plan = db.plans[m.planId];
      if (!plan) continue;
      if (m.status === 'approved') {
        approved.push(formatPlanSummary(plan, m));
      } else {
        requests.push({
          planId: plan.id,
          teamName: plan.teamName,
          organization: plan.organization,
          yearLabel: plan.yearLabel,
          status: m.status,
          requestedAt: m.requestedAt,
        });
      }
    }
    const pendingByPlan = countPendingForUserPlans(db, userId);
    return { plans: approved, joinRequests: requests, pendingByPlan };
  }

  const botService = createBotService({
    botToken,
    botUsername,
    miniAppShortName: env.MINI_APP_SHORT_NAME || '',
    webAppUrl,
    superadminIds,
    getDb: () => store.load(),
    upsertTelegramUser,
    setCreatorStatus,
    requestJoinByInviteCode,
    setPlanMemberStatus,
    persist,
    fetchImpl,
  });

  async function getAuthenticatedSession(req, db) {
    const token = extractSessionToken(req);
    if (!token) return null;
    const tokenHash = hashSessionToken(token);
    const session = db.sessions.find((s) => s.tokenHash === tokenHash);
    if (!session) return null;
    if (session.expiresAt <= Date.now()) {
      db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
      await persist(db);
      return null;
    }
    const user = db.users.find((u) => u.telegramId === session.userId);
    if (!user) return null;
    return { session, user, tokenHash };
  }

  async function requireAuth(req, res, db) {
    const ctx = await getAuthenticatedSession(req, db);
    if (!ctx) {
      sendJson(res, 401, { error: 'Authentication required' });
      return null;
    }
    return ctx;
  }

  async function requireSuperadmin(req, res, db) {
    const ctx = await requireAuth(req, res, db);
    if (!ctx) return null;
    if (!ctx.user.isSuperadmin) {
      sendJson(res, 403, { error: 'App owner (superadmin) access required' });
      return null;
    }
    return ctx;
  }

  async function requirePlanMembership(req, res, db, explicitPlanId = '') {
    const ctx = await requireAuth(req, res, db);
    if (!ctx) return null;
    const planId = explicitPlanId || extractRequestedPlanId(req);
    if (!planId) {
      sendJson(res, 400, { error: 'Missing planId (X-Plan-Id header)' });
      return null;
    }
    const plan = db.plans[planId];
    if (!plan) {
      sendJson(res, 404, { error: 'Plan not found' });
      return null;
    }
    const membership = db.memberships.find(
      (m) => m.planId === planId && m.userId === ctx.user.telegramId
    );
    if (!membership || membership.status !== 'approved') {
      sendJson(res, 403, {
        error:
          membership?.status === 'pending'
            ? 'Your join request is still waiting for plan creator approval'
            : 'You do not have access to this plan',
        code: 'PLAN_ACCESS_DENIED',
      });
      return null;
    }
    return { ...ctx, plan, membership };
  }

  async function requirePlanPermission(req, res, db, permission) {
    const ctx = await requirePlanMembership(req, res, db);
    if (!ctx) return null;
    if (!hasPlanPermission(ctx.membership, ctx.plan.defaultMemberPermissions, permission)) {
      sendJson(res, 403, { error: `Permission required: ${permission}` });
      return null;
    }
    return ctx;
  }

  async function requirePlanAdmin(req, res, db, explicitPlanId = '') {
    const ctx = await requirePlanMembership(req, res, db, explicitPlanId);
    if (!ctx) return null;
    if (!isPlanAdmin(ctx.membership)) {
      sendJson(res, 403, { error: 'Only this plan’s creator or admins can perform this action' });
      return null;
    }
    return ctx;
  }

  async function requirePlanOwner(req, res, db, explicitPlanId = '') {
    const ctx = await requirePlanMembership(req, res, db, explicitPlanId);
    if (!ctx) return null;
    if (!isPlanOwner(ctx.membership)) {
      sendJson(res, 403, { error: 'Only this plan’s creator can perform this action' });
      return null;
    }
    return ctx;
  }

  async function issueSessionResponse(req, res, db, user) {
    const { token, tokenHash } = createSessionToken();
    const expiresAt = Date.now() + SESSION_TTL_MS;
    const userSessions = db.sessions
      .filter((s) => s.userId === user.telegramId && s.expiresAt > Date.now())
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 9);
    db.sessions = [
      ...db.sessions.filter((s) => s.userId !== user.telegramId && s.expiresAt > Date.now()),
      ...userSessions,
      {
        tokenHash,
        userId: user.telegramId,
        createdAt: Date.now(),
        expiresAt,
      },
    ];
    await persist(db);

    const pendingCreatorsCount = user.isSuperadmin
      ? db.users.filter((u) => u.creatorStatus === 'pending').length
      : 0;

    sendJson(
      res,
      200,
      {
        token,
        user: formatPublicUser(user),
        ...listUserPlansPayload(db, user.telegramId),
        pendingCreatorsCount,
      },
      {
        'Set-Cookie': buildCookieHeader(req, token, Math.floor(SESSION_TTL_MS / 1000)),
      }
    );
  }

  async function handleApi(req, res, pathname, method) {
    // Public health check
    if (pathname === '/api/health' && method === 'GET') {
      const body = {
        ok: true,
        storage: store.mode,
        botConfigured: Boolean(botToken),
        telegramLoginEnabled: Boolean(botToken && botUsername),
      };
      if (store.mode === 'redis' || store.mode === 'redis-tcp') {
        try {
          await store.ping();
          body.storageConnected = true;
        } catch (err) {
          body.ok = false;
          body.storageConnected = false;
          body.storageError = err instanceof Error ? err.message : 'Redis ping failed';
          return sendJson(res, 503, body);
        }
      }
      return sendJson(res, 200, body);
    }

    // Telegram Bot webhook
    if (pathname === '/api/telegram/webhook' && method === 'POST') {
      if (!botToken || !webhookSecret) {
        return sendJson(res, 503, { error: 'BOT_TOKEN is not configured' });
      }
      const receivedSecret = String(req.headers['x-telegram-bot-api-secret-token'] || '');
      if (!safeEqualText(receivedSecret, webhookSecret)) {
        return sendJson(res, 403, { error: 'Invalid webhook secret' });
      }
      const update = await readJsonBody(req);
      const db = await store.load();
      await botService.handleUpdate(update, db);
      return sendJson(res, 200, { ok: true });
    }

    // Vercel Cron / automated daily check for monthly contribution reminders (day before collectionDay or customDate)
    if (pathname === '/api/cron/reminders' && (method === 'GET' || method === 'POST')) {
      const cronSecret = (env.CRON_SECRET || '').trim();
      const authHeader = String(req.headers.authorization || '');
      if (cronSecret) {
        if (!safeEqualText(authHeader, `Bearer ${cronSecret}`)) {
          return sendJson(res, 401, { error: 'Unauthorized cron request' });
        }
      } else if (env.VERCEL === '1') {
        return sendJson(res, 401, { error: 'CRON_SECRET required' });
      }
      const cronDb = await store.load();
      const eatInfo = getEatDateInfo();
      let plansTriggered = 0;
      let totalSent = 0;
      for (const plan of Object.values(cronDb.plans)) {
        if (!shouldSendContributionReminderToday(plan.contributionReminder, eatInfo)) continue;
        const msg =
          String(plan.contributionReminder.message || '').trim() ||
          `Reminder: monthly contribution collection for "${plan.teamName}" is coming up.`;
        const result = await botService.broadcastPrivateToPlanMembers(
          cronDb,
          plan,
          msg,
          `💰 Contribution Reminder — ${plan.teamName}`
        );
        plan.contributionReminder.lastSentDate = eatInfo.ymd;
        plansTriggered++;
        totalSent += result.sent;
      }
      if (plansTriggered > 0) await persist(cronDb);
      return sendJson(res, 200, { ok: true, date: eatInfo.ymd, plansTriggered, totalSent });
    }

    // Public auth config
    if (pathname === '/api/auth/config' && method === 'GET') {
      return sendJson(res, 200, {
        telegramLoginEnabled: Boolean(botToken && botUsername),
        telegramWebAppVerifyEnabled: Boolean(botToken),
        botUsername: botUsername || null,
        devLoginEnabled: allowDevLogin,
        storageConfigured: store.mode !== 'unconfigured',
        allPermissions: ALL_PERMISSIONS,
        adminOnlyPermissions: ADMIN_ONLY_PERMISSIONS,
        userConfigurablePermissions: USER_CONFIGURABLE_PERMISSIONS,
      });
    }

    const db = await store.load();

    // Telegram Mini App initData auth
    if (pathname === '/api/auth/telegram-webapp' && method === 'POST') {
      if (!checkRateLimit(`auth:${getClientIp(req)}`, 40, 60_000)) {
        return sendJson(res, 429, { error: 'Too many login attempts. Please wait a moment.' });
      }
      if (!botToken) {
        return sendJson(res, 503, { error: 'BOT_TOKEN is not configured on the server' });
      }
      const body = await readJsonBody(req);
      const verified = verifyTelegramWebAppInitData(body.initData, botToken);
      if (!verified.ok) return sendJson(res, 401, { error: verified.error });
      const user = upsertTelegramUser(db, verified.user);
      return issueSessionResponse(req, res, db, user);
    }

    // Telegram Login Widget auth
    if (pathname === '/api/auth/telegram-widget' && method === 'POST') {
      if (!checkRateLimit(`auth:${getClientIp(req)}`, 40, 60_000)) {
        return sendJson(res, 429, { error: 'Too many login attempts. Please wait a moment.' });
      }
      if (!botToken) {
        return sendJson(res, 503, { error: 'BOT_TOKEN is not configured on the server' });
      }
      const body = await readJsonBody(req);
      const verified = verifyTelegramWidgetAuth(body, botToken);
      if (!verified.ok) return sendJson(res, 401, { error: verified.error });
      const user = upsertTelegramUser(db, verified.user);
      return issueSessionResponse(req, res, db, user);
    }

    // Local development sign-in (strictly disabled unless ALLOW_DEV_LOGIN=true AND no BOT_TOKEN)
    if (pathname === '/api/auth/dev-login' && method === 'POST') {
      if (!allowDevLogin) return sendJson(res, 404, { error: 'Not found' });
      const body = await readJsonBody(req);
      const requested = String(body.role || 'guest');
      const presets = {
        superadmin: {
          profile: { telegramId: 'dev-owner-1', firstName: 'Ebawak', lastName: '(Owner)', username: 'dev_owner' },
          isSuperadmin: true,
          creatorStatus: 'approved',
        },
        creator: {
          profile: { telegramId: 'dev-creator-2', firstName: 'Hundaol', lastName: '(Creator)', username: 'dev_creator' },
          isSuperadmin: false,
          creatorStatus: 'approved',
        },
        guest: {
          profile: { telegramId: 'dev-guest-3', firstName: 'Tolasa', lastName: '(User)', username: 'dev_user' },
          isSuperadmin: false,
          creatorStatus: 'none',
        },
      };
      const preset = presets[requested] || presets.guest;
      const user = upsertTelegramUser(db, preset.profile, {
        isDevAccount: true,
        isSuperadmin: preset.isSuperadmin,
        creatorStatus: preset.creatorStatus,
      });
      return issueSessionResponse(req, res, db, user);
    }

    // Current user session + their plans + pending requests
    if (pathname === '/api/auth/me' && method === 'GET') {
      const ctx = await requireAuth(req, res, db);
      if (!ctx) return;
      const pendingCreatorsCount = ctx.user.isSuperadmin
        ? db.users.filter((u) => u.creatorStatus === 'pending').length
        : 0;
      return sendJson(res, 200, {
        user: formatPublicUser(ctx.user),
        ...listUserPlansPayload(db, ctx.user.telegramId),
        pendingCreatorsCount,
      });
    }

    // Logout
    if (pathname === '/api/auth/logout' && method === 'POST') {
      const ctx = await getAuthenticatedSession(req, db);
      if (ctx) {
        db.sessions = db.sessions.filter((s) => s.tokenHash !== ctx.tokenHash);
        await persist(db);
      }
      return sendJson(res, 200, { ok: true }, { 'Set-Cookie': buildCookieHeader(req, '', 0) });
    }

    // Request Plan Creator status (approved once by global superadmin)
    if (pathname === '/api/creator/request' && method === 'POST') {
      const ctx = await requireAuth(req, res, db);
      if (!ctx) return;
      if (ctx.user.creatorStatus === 'approved') {
        return sendJson(res, 200, { ok: true, notified: false, user: formatPublicUser(ctx.user) });
      }
      if (ctx.user.creatorStatus === 'revoked') {
        return sendJson(res, 403, { error: 'Plan creator access has been revoked for your account' });
      }
      ctx.user.creatorStatus = 'pending';
      ctx.user.creatorRequestedAt = ctx.user.creatorRequestedAt || new Date().toISOString();
      await persist(db);
      const notified = await botService.notifySuperadminsOfCreatorRequest(db, ctx.user, false);
      return sendJson(res, 200, {
        ok: true,
        notified,
        user: formatPublicUser(ctx.user),
      });
    }

    // Global superadmin: list creator requests & all platform users (no private plan contents!)
    if (pathname === '/api/superadmin/creators' && method === 'GET') {
      const ctx = await requireSuperadmin(req, res, db);
      if (!ctx) return;
      const order = { pending: 0, approved: 1, revoked: 2, none: 3 };
      const users = [...db.users]
        .sort((a, b) => {
          const diff = (order[a.creatorStatus] ?? 9) - (order[b.creatorStatus] ?? 9);
          if (diff !== 0) return diff;
          return a.firstName.localeCompare(b.firstName);
        })
        .map((u) => ({
          ...formatPublicUser(u),
          ownedPlansCount: db.memberships.filter(
            (m) => m.userId === u.telegramId && m.role === 'owner' && m.status === 'approved'
          ).length,
        }));
      return sendJson(res, 200, { users });
    }

    // Global superadmin: approve / revoke a user's Plan Creator ability
    const creatorMatch = pathname.match(/^\/api\/superadmin\/creators\/([^/]+)$/);
    if (creatorMatch && method === 'PATCH') {
      const ctx = await requireSuperadmin(req, res, db);
      if (!ctx) return;
      const targetId = decodeURIComponent(creatorMatch[1]);
      const body = await readJsonBody(req);
      if (body.status !== 'approved' && body.status !== 'revoked') {
        return sendJson(res, 400, { error: 'status must be approved or revoked' });
      }
      const target = db.users.find((u) => u.telegramId === targetId);
      if (!target) return sendJson(res, 404, { error: 'User not found' });
      if (target.isSuperadmin && body.status !== 'approved') {
        return sendJson(res, 400, { error: 'Cannot revoke an app owner (superadmin)' });
      }
      const updated = await setCreatorStatus(db, targetId, body.status, ctx.user.telegramId);
      await botService.notifyUserCreatorStatusChanged(updated);
      return sendJson(res, 200, { user: formatPublicUser(updated) });
    }

    // Global superadmin: sync Telegram webhook, commands, and menu button
    if (pathname === '/api/superadmin/telegram/sync' && method === 'POST') {
      const ctx = await requireSuperadmin(req, res, db);
      if (!ctx) return;
      if (!botToken || !botService.hasHttpsWebApp) {
        return sendJson(res, 400, { error: 'BOT_TOKEN and a real HTTPS WEBAPP_URL are required' });
      }
      const result = await botService.configureBot({
        webhookUrl: `${webAppUrl}/api/telegram/webhook`,
        webhookSecret,
      });
      return sendJson(res, 200, { ok: true, ...result });
    }

    // List current user's plans & join requests
    if (pathname === '/api/plans' && method === 'GET') {
      const ctx = await requireAuth(req, res, db);
      if (!ctx) return;
      return sendJson(res, 200, listUserPlansPayload(db, ctx.user.telegramId));
    }

    // Create a new blank plan (approved Plan Creator / superadmin) OR sub-plan (if parent allows)
    if (pathname === '/api/plans' && method === 'POST') {
      const ctx = await requireAuth(req, res, db);
      if (!ctx) return;
      const body = await readJsonBody(req);
      const parentPlanId = typeof body.parentPlanId === 'string' && body.parentPlanId.trim()
        ? body.parentPlanId.trim()
        : null;

      let parentPlan = null;
      let parentMembership = null;
      if (parentPlanId) {
        parentPlan = db.plans[parentPlanId];
        if (!parentPlan) return sendJson(res, 404, { error: 'Parent plan not found' });
        if (parentPlan.parentPlanId) {
          return sendJson(res, 400, { error: 'Sub-plans can only be added under a main plan' });
        }
        parentMembership = db.memberships.find(
          (m) => m.planId === parentPlanId && m.userId === ctx.user.telegramId
        );
        if (!parentMembership || parentMembership.status !== 'approved') {
          return sendJson(res, 403, { error: 'You must be an approved member of the main plan' });
        }
        if (
          !isPlanAdmin(parentMembership) &&
          !parentPlan.allowSubPlans &&
          !hasPlanPermission(parentMembership, parentPlan.defaultMemberPermissions, 'create_subplan')
        ) {
          return sendJson(res, 403, {
            error: 'The plan admin has not allowed members to add sub-plans',
            code: 'SUBPLANS_DISABLED',
          });
        }
      } else if (!ctx.user.isSuperadmin && ctx.user.creatorStatus !== 'approved') {
        return sendJson(res, 403, {
          error: 'Plan Creator approval is required before creating a plan',
          code: 'CREATOR_APPROVAL_REQUIRED',
        });
      }

      const rawAssignee =
        typeof body.assigneeUserId === 'string' && body.assigneeUserId.trim()
          ? body.assigneeUserId.trim()
          : '';
      let assignedOwnerId = ctx.user.telegramId;
      if (rawAssignee && rawAssignee !== ctx.user.telegramId) {
        if (!parentPlan || !isPlanAdmin(parentMembership)) {
          return sendJson(res, 403, {
            error: 'Only the main plan owner or admin can assign a sub-plan to a member',
          });
        }
        const targetMem = db.memberships.find(
          (m) => m.planId === parentPlan.id && m.userId === rawAssignee && m.status === 'approved'
        );
        if (!targetMem) {
          return sendJson(res, 400, { error: 'Assigned user must be an approved member of the main plan' });
        }
        assignedOwnerId = rawAssignee;
      }

      const ownedCount = db.memberships.filter(
        (m) => m.userId === assignedOwnerId && m.role === 'owner'
      ).length;
      if (ownedCount >= 50) {
        return sendJson(res, 400, { error: 'Maximum of 50 plans per creator reached' });
      }

      const teamName = String(body.teamName ?? '').trim().slice(0, 80);
      if (!teamName) return sendJson(res, 400, { error: 'Plan / team name is required' });

      const plan = createBlankPlan({
        teamName,
        organization: body.organization || parentPlan?.organization || '',
        title: body.title,
        yearLabel: body.yearLabel || parentPlan?.yearLabel,
        currencyLabel: body.currencyLabel || parentPlan?.currencyLabel,
        creatorId: assignedOwnerId,
        parentPlanId,
      });

      const ownerMembership = {
        planId: plan.id,
        userId: assignedOwnerId,
        role: 'owner',
        status: 'approved',
        customPermissions: null,
        requestedAt: plan.createdAt,
        approvedAt: plan.createdAt,
        approvedBy: ctx.user.telegramId,
        lastNotifiedAt: 0,
      };

      db.plans[plan.id] = plan;
      db.memberships.push(ownerMembership);

      // Keep the creating admin connected as admin if they assigned the sub-plan to someone else
      let callerMembership = ownerMembership;
      if (assignedOwnerId !== ctx.user.telegramId) {
        callerMembership = {
          planId: plan.id,
          userId: ctx.user.telegramId,
          role: 'admin',
          status: 'approved',
          customPermissions: null,
          requestedAt: plan.createdAt,
          approvedAt: plan.createdAt,
          approvedBy: ctx.user.telegramId,
          lastNotifiedAt: 0,
        };
        db.memberships.push(callerMembership);
      }

      // Keep main plan owner connected as admin of any sub-plan created under their plan
      if (
        parentPlan &&
        parentPlan.creatorId &&
        parentPlan.creatorId !== assignedOwnerId &&
        parentPlan.creatorId !== ctx.user.telegramId
      ) {
        db.memberships.push({
          planId: plan.id,
          userId: parentPlan.creatorId,
          role: 'admin',
          status: 'approved',
          customPermissions: null,
          requestedAt: plan.createdAt,
          approvedAt: plan.createdAt,
          approvedBy: ctx.user.telegramId,
          lastNotifiedAt: 0,
        });
      }

      await persist(db);

      return sendJson(res, 201, {
        plan: formatPlanForMember(plan, callerMembership),
        planSummary: formatPlanSummary(plan, callerMembership),
      });
    }

    // Request to join an existing private plan via invite code
    if (pathname === '/api/plans/join' && method === 'POST') {
      const ctx = await requireAuth(req, res, db);
      if (!ctx) return;
      if (!checkRateLimit(`join:${ctx.user.telegramId}`, 20, 60_000)) {
        return sendJson(res, 429, { error: 'Too many join attempts. Please wait a minute.' });
      }
      const body = await readJsonBody(req);
      const code = normalizeInviteCode(body.inviteCode);
      if (!code || code.length < 8) {
        return sendJson(res, 400, { error: 'Enter a valid 8-character invite code' });
      }

      const result = await requestJoinByInviteCode(db, ctx.user, code);
      if (result.error) {
        return sendJson(res, 404, { error: result.error });
      }
      if (result.membership.status === 'pending') {
        await botService.notifyPlanApproversOfJoinRequest(db, result.plan, ctx.user, result.membership, false);
      }
      if (result.membership.status === 'blocked') {
        return sendJson(res, 403, { error: 'Your request for this plan was rejected or blocked' });
      }

      return sendJson(res, 200, {
        ok: true,
        status: result.membership.status,
        planId: result.plan.id,
        teamName: result.plan.teamName,
        ...listUserPlansPayload(db, ctx.user.telegramId),
      });
    }

    // Plan-scoped management routes: /api/plans/:planId/...
    const planMgmtMatch = pathname.match(
      /^\/api\/plans\/([^/]+)\/(members|invite\/rotate|default-permissions|subplans-setting|announcements|announcements\/send|reminders\/send|group\/broadcast|group\/unlink|members\/([^/]+)\/(status|role|permissions))$/
    );
    if (planMgmtMatch) {
      const planId = decodeURIComponent(planMgmtMatch[1]);
      const action = planMgmtMatch[2];

      if (action === 'members' && method === 'GET') {
        const ctx = await requirePlanAdmin(req, res, db, planId);
        if (!ctx) return;
        const statusOrder = { pending: 0, approved: 1, blocked: 2 };
        const members = db.memberships
          .filter((m) => m.planId === planId)
          .sort((a, b) => {
            const sDiff = (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9);
            if (sDiff !== 0) return sDiff;
            return (PLAN_ROLE_RANK[b.role] || 0) - (PLAN_ROLE_RANK[a.role] || 0);
          })
          .map((m) => {
            const u = db.users.find((x) => x.telegramId === m.userId);
            return formatPlanMember(m, u, ctx.plan);
          });
        return sendJson(res, 200, {
          members,
          inviteCode: ctx.plan.inviteCode,
          inviteLink: botService.buildDeepLink(ctx.plan.inviteCode),
          directAppLink: botService.buildMiniAppDirectLink(ctx.plan.inviteCode),
          addToGroupLink: botService.buildAddToGroupLink(),
          allowSubPlans: Boolean(ctx.plan.allowSubPlans) && !ctx.plan.parentPlanId,
          linkedChatTitle: ctx.plan.linkedChatTitle || '',
          linkedChatType: ctx.plan.linkedChatType || '',
          defaultMemberPermissions: ctx.plan.defaultMemberPermissions,
        });
      }

      if (action === 'announcements' && method === 'GET') {
        const ctx = await requireAuth(req, res, db);
        if (!ctx) return;
        const plan = db.plans[planId];
        if (!plan) return sendJson(res, 404, { error: 'Plan not found' });
        const membership = db.memberships.find((m) => m.planId === planId && m.userId === ctx.user.telegramId);
        if (!hasPlanPermission(membership, plan.defaultMemberPermissions, 'send_announcements')) {
          return sendJson(res, 403, { error: 'Permission required: send_announcements' });
        }
        return sendJson(res, 200, {
          urgentAnnouncement: plan.urgentAnnouncement || '',
          announcementUpdatedAt: plan.announcementUpdatedAt || null,
          contributionReminder: plan.contributionReminder || {
            enabled: false,
            collectionDay: null,
            customDate: '',
            message: '',
            lastSentDate: '',
          },
        });
      }

      if (action === 'announcements' && method === 'PATCH') {
        const ctx = await requireAuth(req, res, db);
        if (!ctx) return;
        const plan = db.plans[planId];
        if (!plan) return sendJson(res, 404, { error: 'Plan not found' });
        const membership = db.memberships.find((m) => m.planId === planId && m.userId === ctx.user.telegramId);
        if (!hasPlanPermission(membership, plan.defaultMemberPermissions, 'send_announcements')) {
          return sendJson(res, 403, { error: 'Permission required: send_announcements' });
        }
        const body = await readJsonBody(req);
        if (typeof body.urgentAnnouncement === 'string') {
          plan.urgentAnnouncement = body.urgentAnnouncement.trim().slice(0, 1000);
          plan.announcementUpdatedAt = plan.urgentAnnouncement ? new Date().toISOString() : null;
        }
        if (body.contributionReminder && typeof body.contributionReminder === 'object') {
          const r = body.contributionReminder;
          const dayNum = r.collectionDay === null || r.collectionDay === '' ? null : Number(r.collectionDay);
          plan.contributionReminder = {
            enabled: Boolean(r.enabled),
            collectionDay: Number.isInteger(dayNum) && dayNum >= 1 && dayNum <= 28 ? dayNum : null,
            customDate: /^\d{4}-\d{2}-\d{2}$/.test(String(r.customDate || '')) ? String(r.customDate) : '',
            message: String(r.message || '').trim().slice(0, 600),
            lastSentDate: plan.contributionReminder?.lastSentDate || '',
          };
        }
        plan.updatedAt = new Date().toISOString();
        await persist(db);
        return sendJson(res, 200, {
          urgentAnnouncement: plan.urgentAnnouncement,
          announcementUpdatedAt: plan.announcementUpdatedAt,
          contributionReminder: plan.contributionReminder,
        });
      }

      if (action === 'announcements/send' && method === 'POST') {
        const ctx = await requireAuth(req, res, db);
        if (!ctx) return;
        const plan = db.plans[planId];
        if (!plan) return sendJson(res, 404, { error: 'Plan not found' });
        const membership = db.memberships.find((m) => m.planId === planId && m.userId === ctx.user.telegramId);
        if (!hasPlanPermission(membership, plan.defaultMemberPermissions, 'send_announcements')) {
          return sendJson(res, 403, { error: 'Permission required: send_announcements' });
        }
        const body = await readJsonBody(req);
        const text = typeof body.text === 'string' && body.text.trim()
          ? body.text.trim().slice(0, 1000)
          : String(plan.urgentAnnouncement || '').trim();
        if (!text) return sendJson(res, 400, { error: 'Enter an announcement message first' });
        plan.urgentAnnouncement = text;
        plan.announcementUpdatedAt = new Date().toISOString();
        await persist(db);
        const result = await botService.broadcastPrivateToPlanMembers(
          db,
          plan,
          text,
          `📢 ${plan.teamName}`
        );
        return sendJson(res, 200, { ok: true, ...result, urgentAnnouncement: text });
      }

      if (action === 'reminders/send' && method === 'POST') {
        const ctx = await requireAuth(req, res, db);
        if (!ctx) return;
        const plan = db.plans[planId];
        if (!plan) return sendJson(res, 404, { error: 'Plan not found' });
        const membership = db.memberships.find((m) => m.planId === planId && m.userId === ctx.user.telegramId);
        if (!hasPlanPermission(membership, plan.defaultMemberPermissions, 'send_announcements')) {
          return sendJson(res, 403, { error: 'Permission required: send_announcements' });
        }
        const body = await readJsonBody(req);
        const msg = typeof body.message === 'string' && body.message.trim()
          ? body.message.trim().slice(0, 600)
          : String(plan.contributionReminder?.message || '').trim() ||
            `Reminder: monthly contribution collection for "${plan.teamName}" is coming up.`;
        const result = await botService.broadcastPrivateToPlanMembers(
          db,
          plan,
          msg,
          `💰 Contribution Reminder — ${plan.teamName}`
        );
        plan.contributionReminder = {
          ...(plan.contributionReminder || {}),
          lastSentDate: getEatDateInfo().ymd,
        };
        await persist(db);
        return sendJson(res, 200, { ok: true, ...result });
      }

      if (action === 'subplans-setting' && method === 'PATCH') {
        const ctx = await requirePlanAdmin(req, res, db, planId);
        if (!ctx) return;
        if (ctx.plan.parentPlanId) {
          return sendJson(res, 400, { error: 'Cannot enable sub-plans on a sub-plan' });
        }
        const body = await readJsonBody(req);
        ctx.plan.allowSubPlans = Boolean(body.allowSubPlans);
        ctx.plan.updatedAt = new Date().toISOString();
        await persist(db);
        return sendJson(res, 200, { allowSubPlans: ctx.plan.allowSubPlans });
      }

      if (action === 'group/broadcast' && method === 'POST') {
        const ctx = await requirePlanAdmin(req, res, db, planId);
        if (!ctx) return;
        if (!ctx.plan.linkedChatId) {
          return sendJson(res, 400, { error: 'No group or channel linked to this plan yet' });
        }
        const sent = await botService.postPlanCardToChat(ctx.plan.linkedChatId, ctx.plan);
        if (!sent) return sendJson(res, 502, { error: 'Could not update launcher in the linked group/channel' });
        await persist(db);
        return sendJson(res, 200, { ok: true });
      }

      if (action === 'group/unlink' && method === 'POST') {
        const ctx = await requirePlanAdmin(req, res, db, planId);
        if (!ctx) return;
        ctx.plan.linkedChatId = null;
        ctx.plan.linkedChatTitle = '';
        ctx.plan.linkedChatType = '';
        ctx.plan.linkedMessageId = null;
        ctx.plan.updatedAt = new Date().toISOString();
        await persist(db);
        return sendJson(res, 200, { ok: true });
      }

      if (action === 'invite/rotate' && method === 'POST') {
        const ctx = await requirePlanAdmin(req, res, db, planId);
        if (!ctx) return;
        const usedCodes = new Set(Object.values(db.plans).map((p) => normalizeInviteCode(p.inviteCode)));
        let nextCode = generateInviteCode();
        for (let i = 0; i < 5 && usedCodes.has(normalizeInviteCode(nextCode)); i++) {
          nextCode = generateInviteCode();
        }
        ctx.plan.inviteCode = nextCode;
        ctx.plan.updatedAt = new Date().toISOString();
        if (ctx.plan.linkedChatId) {
          await botService.postPlanCardToChat(ctx.plan.linkedChatId, ctx.plan);
        }
        await persist(db);
        return sendJson(res, 200, {
          inviteCode: ctx.plan.inviteCode,
          inviteLink: botService.buildDeepLink(ctx.plan.inviteCode),
        });
      }

      if (action === 'default-permissions' && method === 'PATCH') {
        const ctx = await requirePlanAdmin(req, res, db, planId);
        if (!ctx) return;
        const body = await readJsonBody(req);
        ctx.plan.defaultMemberPermissions = sanitizeUserPermissions(body.permissions);
        ctx.plan.updatedAt = new Date().toISOString();
        await persist(db);
        const members = db.memberships
          .filter((m) => m.planId === planId)
          .map((m) => formatPlanMember(m, db.users.find((x) => x.telegramId === m.userId), ctx.plan));
        return sendJson(res, 200, {
          defaultMemberPermissions: ctx.plan.defaultMemberPermissions,
          members,
        });
      }

      const memberSub = planMgmtMatch[4];
      const targetUserId = planMgmtMatch[3] ? decodeURIComponent(planMgmtMatch[3]) : '';

      if (memberSub === 'status' && method === 'PATCH') {
        const ctx = await requirePlanAdmin(req, res, db, planId);
        if (!ctx) return;
        const body = await readJsonBody(req);
        if (!isValidMemberStatus(body.status)) {
          return sendJson(res, 400, { error: 'Invalid status' });
        }
        const targetMembership = db.memberships.find(
          (m) => m.planId === planId && m.userId === targetUserId
        );
        if (!targetMembership) return sendJson(res, 404, { error: 'Member not found' });
        if (targetMembership.role === 'owner' && body.status !== 'approved') {
          return sendJson(res, 400, { error: 'Cannot block the plan creator' });
        }
        if (targetMembership.role === 'admin' && ctx.membership.role !== 'owner' && body.status !== 'approved') {
          return sendJson(res, 403, { error: 'Only the plan creator can block a plan admin' });
        }
        const updated = await setPlanMemberStatus(db, planId, targetUserId, body.status, ctx.user.telegramId);
        if (body.status === 'approved' || body.status === 'blocked') {
          await botService.notifyUserMembershipChanged(ctx.plan, updated);
          if (body.status === 'approved') {
            const targetUser = db.users.find((x) => x.telegramId === targetUserId);
            if (targetUser) await botService.notifyLinkedChatMemberJoined(ctx.plan, targetUser);
          }
        }
        return sendJson(res, 200, {
          member: formatPlanMember(updated, db.users.find((x) => x.telegramId === targetUserId), ctx.plan),
        });
      }

      if (memberSub === 'role' && method === 'PATCH') {
        const ctx = await requirePlanOwner(req, res, db, planId);
        if (!ctx) return;
        const body = await readJsonBody(req);
        if (body.role !== 'member' && body.role !== 'admin') {
          return sendJson(res, 400, { error: 'role must be member or admin' });
        }
        const targetMembership = db.memberships.find(
          (m) => m.planId === planId && m.userId === targetUserId
        );
        if (!targetMembership) return sendJson(res, 404, { error: 'Member not found' });
        if (targetMembership.role === 'owner') {
          return sendJson(res, 400, { error: 'Cannot change the plan creator’s role' });
        }
        targetMembership.role = body.role;
        targetMembership.status = 'approved';
        if (body.role === 'admin') targetMembership.customPermissions = null;
        await persist(db);
        return sendJson(res, 200, {
          member: formatPlanMember(
            targetMembership,
            db.users.find((x) => x.telegramId === targetUserId),
            ctx.plan
          ),
        });
      }

      if (memberSub === 'permissions' && method === 'PATCH') {
        const ctx = await requirePlanAdmin(req, res, db, planId);
        if (!ctx) return;
        const targetMembership = db.memberships.find(
          (m) => m.planId === planId && m.userId === targetUserId
        );
        if (!targetMembership) return sendJson(res, 404, { error: 'Member not found' });
        if (targetMembership.role !== 'member') {
          return sendJson(res, 400, { error: 'Plan creators and admins automatically have full access' });
        }
        const body = await readJsonBody(req);
        if (body.permissions === null) {
          targetMembership.customPermissions = null;
        } else if (Array.isArray(body.permissions)) {
          targetMembership.customPermissions = sanitizeUserPermissions(body.permissions);
        } else {
          return sendJson(res, 400, { error: 'permissions must be an array or null' });
        }
        await persist(db);
        return sendJson(res, 200, {
          member: formatPlanMember(
            targetMembership,
            db.users.find((x) => x.telegramId === targetUserId),
            ctx.plan
          ),
        });
      }
    }

    // Active-plan data routes (scoped via X-Plan-Id header / ?planId=...)
    if (pathname === '/api/plan' && method === 'GET') {
      const ctx = await requirePlanMembership(req, res, db);
      if (!ctx) return;
      const canSee =
        hasPlanPermission(ctx.membership, ctx.plan.defaultMemberPermissions, 'view_overview') ||
        hasPlanPermission(ctx.membership, ctx.plan.defaultMemberPermissions, 'view_activities') ||
        hasPlanPermission(ctx.membership, ctx.plan.defaultMemberPermissions, 'view_budget') ||
        hasPlanPermission(ctx.membership, ctx.plan.defaultMemberPermissions, 'view_reports') ||
        hasPlanPermission(ctx.membership, ctx.plan.defaultMemberPermissions, 'create_subplan') ||
        hasPlanPermission(ctx.membership, ctx.plan.defaultMemberPermissions, 'share_summary') ||
        hasPlanPermission(ctx.membership, ctx.plan.defaultMemberPermissions, 'export_data');
      if (!canSee) {
        return sendJson(res, 403, { error: 'No plan view permissions assigned to your account' });
      }
      return sendJson(res, 200, {
        plan: formatPlanForMember(ctx.plan, ctx.membership),
        membership: formatPlanSummary(ctx.plan, ctx.membership),
      });
    }

    if (pathname === '/api/plan/meta' && method === 'PATCH') {
      const ctx = await requirePlanAdmin(req, res, db);
      if (!ctx) return;
      const body = await readJsonBody(req);
      if (typeof body.teamName === 'string' && body.teamName.trim()) {
        ctx.plan.teamName = body.teamName.trim().slice(0, 80);
      }
      if (typeof body.organization === 'string') {
        ctx.plan.organization = body.organization.trim().slice(0, 120);
      }
      if (typeof body.title === 'string' && body.title.trim()) {
        ctx.plan.title = body.title.trim().slice(0, 200);
      }
      if (typeof body.yearLabel === 'string' && body.yearLabel.trim()) {
        ctx.plan.yearLabel = body.yearLabel.trim().slice(0, 16);
      }
      if (typeof body.currencyLabel === 'string' && body.currencyLabel.trim()) {
        ctx.plan.currencyLabel = body.currencyLabel.trim().slice(0, 20);
      }
      ctx.plan.updatedAt = new Date().toISOString();
      if (ctx.plan.linkedChatId) {
        await botService.postPlanCardToChat(ctx.plan.linkedChatId, ctx.plan);
      }
      await persist(db);
      return sendJson(res, 200, { plan: formatPlanForMember(ctx.plan, ctx.membership) });
    }

    if (pathname === '/api/plan/activities' && method === 'POST') {
      const ctx = await requirePlanAdmin(req, res, db);
      if (!ctx) return;
      if (ctx.plan.activities.length >= 500) {
        return sendJson(res, 400, { error: 'Maximum of 500 activities reached' });
      }
      const body = await readJsonBody(req);
      const nextOrder = ctx.plan.activities.reduce((m, a) => Math.max(m, a.order), 0) + 1;
      const parsed = sanitizeActivityInput({ ...body, id: undefined }, nextOrder);
      if (parsed.error) return sendJson(res, 400, { error: parsed.error });
      ctx.plan.activities.push(parsed.activity);
      ctx.plan.updatedAt = new Date().toISOString();
      await persist(db);
      return sendJson(res, 201, {
        plan: formatPlanForMember(ctx.plan, ctx.membership),
        activity: parsed.activity,
      });
    }

    if (pathname === '/api/plan/roster' && method === 'GET') {
      const ctx = await requirePlanMembership(req, res, db);
      if (!ctx) return;
      const isAdmin = isPlanAdmin(ctx.membership);
      const members = db.memberships
        .filter((m) => m.planId === ctx.plan.id && m.status === 'approved' && (isAdmin || m.userId === ctx.user.telegramId))
        .map((m) => {
          const u = db.users.find((x) => x.telegramId === m.userId);
          const name = [u?.firstName, u?.lastName].filter(Boolean).join(' ').trim() || 'Member';
          return {
            id: m.userId,
            name,
            ...(u?.username ? { username: u.username } : {}),
          };
        });
      return sendJson(res, 200, { members });
    }

    const actMatch = pathname.match(/^\/api\/plan\/activities\/([^/]+)(\/progress|\/cost|\/attendance)?$/);
    if (actMatch) {
      const activityId = decodeURIComponent(actMatch[1]);
      const subRoute = actMatch[2] || '';

      if (subRoute === '/attendance' && method === 'PUT') {
        const ctx = await requirePlanAdmin(req, res, db);
        if (!ctx) return;
        const existing = ctx.plan.activities.find((a) => a.id === activityId);
        if (!existing) return sendJson(res, 404, { error: 'Activity not found' });
        const body = await readJsonBody(req);
        const date = String(body.date || '').trim();
        if (!/^(\d{4}-\d{2}(-\d{2})?|s[1-9]\d{0,3})$/.test(date)) {
          return sendJson(res, 400, { error: 'Valid session key (s1..sN) or date is required' });
        }
        const sessionMatch = date.match(/^s(\d+)$/);
        if (sessionMatch && Number(sessionMatch[1]) > existing.quantity) {
          return sendJson(res, 400, { error: `Session number cannot exceed quantity (${existing.quantity})` });
        }
        const rawEntries = body.entries;
        if (!rawEntries || typeof rawEntries !== 'object' || Array.isArray(rawEntries)) {
          return sendJson(res, 400, { error: 'entries object is required' });
        }
        const cleanEntries = {};
        let count = 0;
        for (const [key, val] of Object.entries(rawEntries)) {
          if (count >= 200) break;
          const safeKey = String(key || '').trim().slice(0, 80);
          if (!safeKey || !val || typeof val !== 'object') continue;
          const status = VALID_ATTENDANCE_STATUSES.has(val.status) ? val.status : null;
          if (!status) continue;
          const entry = { status };
          if (typeof val.name === 'string' && val.name.trim()) {
            entry.name = val.name.trim().slice(0, 80);
          }
          if (val.amount !== null && val.amount !== undefined && val.amount !== '') {
            const num = Number(val.amount);
            if (Number.isFinite(num) && num >= 0) entry.amount = Math.round(num);
          }
          cleanEntries[safeKey] = entry;
          count++;
        }
        if (!existing.attendanceRecords || typeof existing.attendanceRecords !== 'object') {
          existing.attendanceRecords = {};
        }
        if (Object.keys(existing.attendanceRecords).length >= 366 && !existing.attendanceRecords[date]) {
          return sendJson(res, 400, { error: 'Maximum attendance dates reached for this activity' });
        }
        existing.attendanceEnabled = true;
        existing.attendanceRecords[date] = cleanEntries;
        existing.completedCount = countFilledAttendanceSessions(existing);
        ctx.plan.updatedAt = new Date().toISOString();
        await persist(db);
        return sendJson(res, 200, {
          plan: formatPlanForMember(ctx.plan, ctx.membership),
          activity: existing,
        });
      }

      if (subRoute === '/progress' && method === 'PATCH') {
        const ctx = await requirePlanPermission(req, res, db, 'track_progress');
        if (!ctx) return;
        const existing = ctx.plan.activities.find((a) => a.id === activityId);
        if (!existing) return sendJson(res, 404, { error: 'Activity not found' });
        const body = await readJsonBody(req);
        const delta = Number(body.delta ?? 0);
        if (!Number.isFinite(delta)) return sendJson(res, 400, { error: 'Invalid delta' });
        const nextDone = Math.min(
          existing.quantity,
          Math.max(0, existing.completedCount + Math.round(delta))
        );
        if (existing.attendanceEnabled && nextDone > existing.completedCount) {
          const filled = countFilledAttendanceSessions(existing);
          if (nextDone > filled) {
            return sendJson(res, 400, {
              error: `Record attendance for each session first (${filled}/${existing.quantity} completed).`,
              code: 'ATTENDANCE_REQUIRED',
            });
          }
        }
        const todayStr = new Date().toISOString().slice(0, 10);
        const dates = Array.isArray(existing.completedDates) ? [...existing.completedDates] : [];
        if (nextDone > existing.completedCount) {
          const added = nextDone - existing.completedCount;
          for (let i = 0; i < added && dates.length < 366; i++) {
            dates.push(todayStr);
          }
        } else if (nextDone < existing.completedCount) {
          const removed = existing.completedCount - nextDone;
          for (let i = 0; i < removed && dates.length > 0; i++) {
            dates.pop();
          }
        }
        existing.completedCount = nextDone;
        if (dates.length > 0) existing.completedDates = dates;
        else delete existing.completedDates;
        ctx.plan.updatedAt = new Date().toISOString();
        await persist(db);
        return sendJson(res, 200, {
          plan: formatPlanForMember(ctx.plan, ctx.membership),
          activity: existing,
        });
      }

      if (subRoute === '/cost' && method === 'PATCH') {
        const ctx = await requirePlanPermission(req, res, db, 'edit_budget');
        if (!ctx) return;
        const existing = ctx.plan.activities.find((a) => a.id === activityId);
        if (!existing) return sendJson(res, 404, { error: 'Activity not found' });
        const body = await readJsonBody(req);
        let plannedCost = null;
        if (body.plannedCost !== null && body.plannedCost !== undefined && body.plannedCost !== '') {
          const num = Number(body.plannedCost);
          if (!Number.isFinite(num) || num < 0) {
            return sendJson(res, 400, { error: 'Invalid planned cost' });
          }
          plannedCost = Math.round(num);
        }
        existing.plannedCost = plannedCost;
        ctx.plan.updatedAt = new Date().toISOString();
        await persist(db);
        return sendJson(res, 200, {
          plan: formatPlanForMember(ctx.plan, ctx.membership),
          activity: existing,
        });
      }

      if (!subRoute && method === 'PATCH') {
        const ctx = await requirePlanMembership(req, res, db);
        if (!ctx) return;
        const existing = ctx.plan.activities.find((a) => a.id === activityId);
        if (!existing) return sendJson(res, 404, { error: 'Activity not found' });
        const body = await readJsonBody(req);

        const canEdit = hasPlanPermission(ctx.membership, ctx.plan.defaultMemberPermissions, 'edit_activity');
        const canBudget = hasPlanPermission(ctx.membership, ctx.plan.defaultMemberPermissions, 'edit_budget');
        const canProgress = hasPlanPermission(ctx.membership, ctx.plan.defaultMemberPermissions, 'track_progress');

        const costChanged =
          (body.plannedCost !== undefined && body.plannedCost !== existing.plannedCost) ||
          (body.actualCost !== undefined && body.actualCost !== existing.actualCost);
        const progressChanged =
          body.completedCount !== undefined && Number(body.completedCount) !== existing.completedCount;
        const metaChanged =
          (body.title !== undefined && String(body.title).trim() !== existing.title) ||
          (body.quantity !== undefined && Number(body.quantity) !== existing.quantity) ||
          (body.category !== undefined && body.category !== existing.category) ||
          (body.quarter !== undefined && body.quarter !== existing.quarter) ||
          (body.notes !== undefined && String(body.notes).trim() !== existing.notes);

        if (metaChanged && !canEdit) {
          return sendJson(res, 403, { error: 'Permission required: edit_activity' });
        }
        if (costChanged && !canBudget && !canEdit) {
          return sendJson(res, 403, { error: 'Permission required: edit_budget' });
        }
        if (progressChanged && !canProgress && !canEdit) {
          return sendJson(res, 403, { error: 'Permission required: track_progress' });
        }
        if (!metaChanged && !costChanged && !progressChanged && !canEdit) {
          return sendJson(res, 403, { error: 'Permission required: edit_activity' });
        }

        const merged = {
          ...existing,
          ...(canEdit
            ? {
                title: body.title ?? existing.title,
                quantity: body.quantity ?? existing.quantity,
                category: body.category ?? existing.category,
                quarter: body.quarter ?? existing.quarter,
                notes: body.notes ?? existing.notes,
                attendanceEnabled:
                  body.attendanceEnabled !== undefined
                    ? Boolean(body.attendanceEnabled)
                    : existing.attendanceEnabled,
                attendanceMode:
                  body.attendanceMode !== undefined
                    ? body.attendanceMode
                    : existing.attendanceMode,
                contributionAmount:
                  body.contributionAmount !== undefined
                    ? body.contributionAmount
                    : existing.contributionAmount,
              }
            : {}),
          attendanceRecords: existing.attendanceRecords,
          ...(canEdit || canProgress ? { completedCount: body.completedCount ?? existing.completedCount } : {}),
          ...(canEdit || canBudget
            ? {
                plannedCost: body.plannedCost !== undefined ? body.plannedCost : existing.plannedCost,
                actualCost: body.actualCost !== undefined ? body.actualCost : existing.actualCost,
              }
            : {}),
        };

        const parsed = sanitizeActivityInput(merged, existing.order);
        if (parsed.error) return sendJson(res, 400, { error: parsed.error });
        if (parsed.activity.attendanceEnabled) {
          const filled = countFilledAttendanceSessions(parsed.activity);
          if (parsed.activity.completedCount > filled) {
            return sendJson(res, 400, {
              error: `Record attendance for each session first (${filled}/${parsed.activity.quantity} completed).`,
              code: 'ATTENDANCE_REQUIRED',
            });
          }
        }
        parsed.activity.id = existing.id;
        parsed.activity.order = existing.order;

        ctx.plan.activities = ctx.plan.activities.map((a) =>
          a.id === existing.id ? parsed.activity : a
        );
        ctx.plan.updatedAt = new Date().toISOString();
        await persist(db);
        return sendJson(res, 200, {
          plan: formatPlanForMember(ctx.plan, ctx.membership),
          activity: parsed.activity,
        });
      }

      if (!subRoute && method === 'DELETE') {
        const ctx = await requirePlanAdmin(req, res, db);
        if (!ctx) return;
        const existing = ctx.plan.activities.find((a) => a.id === activityId);
        if (!existing) return sendJson(res, 404, { error: 'Activity not found' });
        ctx.plan.activities = ctx.plan.activities
          .filter((a) => a.id !== activityId)
          .sort((a, b) => a.order - b.order)
          .map((a, idx) => ({ ...a, order: idx + 1 }));
        ctx.plan.updatedAt = new Date().toISOString();
        await persist(db);
        return sendJson(res, 200, { plan: formatPlanForMember(ctx.plan, ctx.membership) });
      }
    }

    if (pathname === '/api/plan/import' && method === 'POST') {
      const ctx = await requirePlanAdmin(req, res, db);
      if (!ctx) return;
      const body = await readJsonBody(req);
      if (!Array.isArray(body.activities) || body.activities.length === 0) {
        return sendJson(res, 400, { error: 'No activities provided' });
      }
      if (body.activities.length > 500) {
        return sendJson(res, 400, { error: 'Too many activities (max 500)' });
      }
      const sanitized = [];
      for (let i = 0; i < body.activities.length; i++) {
        const parsed = sanitizeActivityInput(body.activities[i], i + 1);
        if (parsed.error) return sendJson(res, 400, { error: `Row ${i + 1}: ${parsed.error}` });
        sanitized.push(parsed.activity);
      }
      if (typeof body.title === 'string' && body.title.trim()) {
        ctx.plan.title = body.title.trim().slice(0, 240);
      }
      ctx.plan.sourceFileName = 'Imported spreadsheet';
      ctx.plan.activities = sanitized;
      ctx.plan.updatedAt = new Date().toISOString();
      await persist(db);
      return sendJson(res, 200, { plan: formatPlanForMember(ctx.plan, ctx.membership) });
    }

    if (pathname === '/api/plan/reset' && method === 'POST') {
      const ctx = await requirePlanAdmin(req, res, db);
      if (!ctx) return;
      ctx.plan.activities = [];
      ctx.plan.sourceFileName = '';
      ctx.plan.updatedAt = new Date().toISOString();
      await persist(db);
      return sendJson(res, 200, { plan: formatPlanForMember(ctx.plan, ctx.membership) });
    }

    return sendJson(res, 404, { error: 'API endpoint not found' });
  }

  return {
    handleApi,
    botService,
    store,
    webhookSecret,
    config: {
      botTokenConfigured: Boolean(botToken),
      botUsername,
      webAppUrl,
      allowDevLogin,
    },
  };
}
