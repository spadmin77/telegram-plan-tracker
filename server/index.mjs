import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createSessionToken,
  hashSessionToken,
  verifyTelegramWebAppInitData,
  verifyTelegramWidgetAuth,
} from './auth.mjs';
import { createBotService } from './bot.mjs';
import {
  ALL_PERMISSIONS,
  ROLE_RANK,
  SHARED_WORKSPACE_ID,
  createBlankPlan,
  createInitialPlan,
  hasPermission,
  isValidApprovalStatus,
  isValidRole,
  isValidWorkspaceMode,
  sanitizePermissions,
} from './permissions.mjs';
import {
  ensureWorkspaceForUser,
  formatPublicUser,
  loadDb,
  pruneExpiredSessions,
  saveDb,
} from './store.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

// Load .env from project root without overriding existing process.env vars
function loadDotEnv() {
  const envPath = path.join(ROOT_DIR, '.env');
  if (!fs.existsSync(envPath)) return;
  try {
    const content = fs.readFileSync(envPath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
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
  } catch {
    // ignore unreadable .env
  }
}

loadDotEnv();

const PORT = Number(process.env.PORT || 3001);
const BOT_TOKEN = (process.env.BOT_TOKEN || '').trim();
const BOT_USERNAME = (process.env.BOT_USERNAME || '').trim().replace(/^@/, '');
const WEBAPP_URL = (process.env.WEBAPP_URL || '').trim();
const DISABLE_BOT_POLLER = process.env.DISABLE_BOT_POLLER === 'true';
const ALLOW_DEV_LOGIN = process.env.ALLOW_DEV_LOGIN === 'true' && !BOT_TOKEN;
const SUPERADMIN_IDS = new Set(
  (process.env.SUPERADMIN_IDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
);

const SESSION_COOKIE = 'ber_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_BODY_BYTES = 2 * 1024 * 1024;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const VALID_CATEGORIES = new Set([
  'worship',
  'prayer',
  'training',
  'media',
  'charity',
  'fellowship',
  'other',
]);

const VALID_QUARTERS = new Set(['', 'Q1', 'Q2', 'Q3', 'Q4']);

const db = loadDb();

function persist() {
  pruneExpiredSessions(db);
  saveDb(db);
}

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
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
    const v = part.slice(idx + 1).trim();
    out[k] = decodeURIComponent(v);
  }
  return out;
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

function buildCookieHeader(req, token, maxAgeSeconds) {
  const isHttps =
    req.headers['x-forwarded-proto'] === 'https' || Boolean(req.socket.encrypted);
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

function getAuthenticatedSession(req) {
  const token = extractSessionToken(req);
  if (!token) return null;
  const tokenHash = hashSessionToken(token);
  const session = db.sessions.find((s) => s.tokenHash === tokenHash);
  if (!session) return null;
  if (session.expiresAt <= Date.now()) {
    db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
    persist();
    return null;
  }
  const user = db.users.find((u) => u.telegramId === session.userId);
  if (!user) return null;
  return { session, user, tokenHash };
}

function requireAuth(req, res) {
  const ctx = getAuthenticatedSession(req);
  if (!ctx) {
    sendJson(res, 401, { error: 'Authentication required' });
    return null;
  }
  return ctx;
}

function requireApprovedAuth(req, res) {
  const ctx = requireAuth(req, res);
  if (!ctx) return null;
  if (ctx.user.approvalStatus !== 'approved') {
    sendJson(res, 403, {
      error:
        ctx.user.approvalStatus === 'blocked'
          ? 'Your account has been blocked by an administrator'
          : 'Your account is waiting for admin approval',
      code: 'APPROVAL_REQUIRED',
      approvalStatus: ctx.user.approvalStatus,
    });
    return null;
  }
  return ctx;
}

function requirePermission(req, res, permission) {
  const ctx = requireApprovedAuth(req, res);
  if (!ctx) return null;
  if (!hasPermission(ctx.user, db.settings.defaultUserPermissions, permission)) {
    sendJson(res, 403, { error: `Permission required: ${permission}` });
    return null;
  }
  return ctx;
}

function requireRole(req, res, minRole) {
  const ctx = requireApprovedAuth(req, res);
  if (!ctx) return null;
  if ((ROLE_RANK[ctx.user.role] || 0) < (ROLE_RANK[minRole] || 99)) {
    sendJson(res, 403, { error: `Role required: ${minRole}` });
    return null;
  }
  return ctx;
}

function upsertTelegramUser(profile, forcedRole = null, isDevAccount = false, forcedApproval = null) {
  const now = new Date().toISOString();
  let user = db.users.find((u) => u.telegramId === profile.telegramId);
  const isEnvSuperadmin = SUPERADMIN_IDS.has(profile.telegramId);

  if (!user) {
    const hasSuperadmin = db.users.some((u) => u.role === 'superadmin');
    let initialRole = 'user';
    if (isEnvSuperadmin || (!hasSuperadmin && SUPERADMIN_IDS.size === 0 && !isDevAccount)) {
      initialRole = 'superadmin';
    } else if (forcedRole && isValidRole(forcedRole)) {
      initialRole = forcedRole;
    }

    let approvalStatus = db.settings.requireApproval ? 'pending' : 'approved';
    if (initialRole === 'superadmin' || initialRole === 'admin') {
      approvalStatus = 'approved';
    }
    if (forcedApproval && isValidApprovalStatus(forcedApproval)) {
      approvalStatus = forcedApproval;
    }

    const workspaceMode =
      initialRole === 'superadmin' || initialRole === 'admin'
        ? 'shared'
        : isDevAccount && approvalStatus === 'approved'
          ? 'shared'
          : 'own';

    user = {
      telegramId: profile.telegramId,
      firstName: profile.firstName,
      lastName: profile.lastName || '',
      username: profile.username || '',
      photoUrl: profile.photoUrl || '',
      role: initialRole,
      approvalStatus,
      workspaceMode,
      customPermissions: null,
      isDevAccount: Boolean(isDevAccount),
      createdAt: now,
      lastLoginAt: now,
      requestedAt: now,
      approvedAt: approvalStatus === 'approved' ? now : null,
      approvedBy: approvalStatus === 'approved' ? 'system' : null,
      lastNotifiedAt: 0,
    };
    db.users.push(user);
  } else {
    user.firstName = profile.firstName;
    user.lastName = profile.lastName || '';
    user.username = profile.username || '';
    user.photoUrl = profile.photoUrl || user.photoUrl || '';
    user.lastLoginAt = now;
    if (isEnvSuperadmin) {
      user.role = 'superadmin';
      user.approvalStatus = 'approved';
      user.workspaceMode = 'shared';
    } else if (isDevAccount) {
      if (forcedRole && isValidRole(forcedRole)) user.role = forcedRole;
      if (forcedApproval && isValidApprovalStatus(forcedApproval)) {
        user.approvalStatus = forcedApproval;
      }
    }
  }

  return user;
}

function setUserApproval(targetId, status, workspaceMode, actorId) {
  const target = db.users.find((u) => u.telegramId === targetId);
  if (!target) return null;
  if (!isValidApprovalStatus(status)) return null;

  if (SUPERADMIN_IDS.has(target.telegramId) && status !== 'approved') {
    return target; // Protect env-configured superadmin from accidental lock-out
  }

  target.approvalStatus = status;
  if (status === 'approved') {
    target.approvedAt = new Date().toISOString();
    target.approvedBy = actorId || 'admin';
    if (target.role === 'user' && workspaceMode && isValidWorkspaceMode(workspaceMode)) {
      target.workspaceMode = workspaceMode;
    }
    ensureWorkspaceForUser(db, target);
  } else if (status === 'blocked') {
    // Immediately revoke active sessions
    db.sessions = db.sessions.filter((s) => s.userId !== target.telegramId);
  }

  persist();
  return target;
}

const botService = createBotService({
  botToken: BOT_TOKEN,
  webAppUrl: WEBAPP_URL,
  superadminIds: SUPERADMIN_IDS,
  getDb: () => db,
  upsertTelegramUser,
  setUserApproval,
  persist,
});

function issueSessionResponse(req, res, user) {
  const { token, tokenHash } = createSessionToken();
  const expiresAt = Date.now() + SESSION_TTL_MS;
  db.sessions.push({
    tokenHash,
    userId: user.telegramId,
    createdAt: Date.now(),
    expiresAt,
  });
  persist();

  sendJson(
    res,
    200,
    {
      token,
      user: formatPublicUser(user, db.settings.defaultUserPermissions),
      defaultUserPermissions: db.settings.defaultUserPermissions,
      requireApproval: db.settings.requireApproval,
    },
    {
      'Set-Cookie': buildCookieHeader(req, token, Math.floor(SESSION_TTL_MS / 1000)),
    }
  );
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

  const category = VALID_CATEGORIES.has(input?.category) ? input.category : 'other';
  const quarter = VALID_QUARTERS.has(input?.quarter) ? input.quarter : '';
  const notes = String(input?.notes ?? '').trim().slice(0, 1000);
  const orderRaw = Number(input?.order ?? fallbackOrder);
  const order = Number.isFinite(orderRaw) && orderRaw > 0 ? Math.round(orderRaw) : fallbackOrder;
  const titleEn = input?.titleEn ? String(input.titleEn).trim().slice(0, 200) : undefined;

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
    },
  };
}

function serveStatic(req, res, pathname) {
  if (!fs.existsSync(DIST_DIR)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Frontend build not found. Run "npm run build" first.');
    return;
  }

  const safePath = pathname === '/' ? '/index.html' : pathname;
  const resolved = path.normalize(path.join(DIST_DIR, safePath));
  if (!resolved.startsWith(DIST_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  let filePath = resolved;
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    if (path.extname(safePath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    filePath = path.join(DIST_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
  });
  fs.createReadStream(filePath).pipe(res);
}

async function handleApi(req, res, pathname, method) {
  // Public auth config
  if (pathname === '/api/auth/config' && method === 'GET') {
    return sendJson(res, 200, {
      telegramLoginEnabled: Boolean(BOT_TOKEN && BOT_USERNAME),
      telegramWebAppVerifyEnabled: Boolean(BOT_TOKEN),
      botUsername: BOT_USERNAME || null,
      devLoginEnabled: ALLOW_DEV_LOGIN,
      requireApproval: db.settings.requireApproval,
      allPermissions: ALL_PERMISSIONS,
    });
  }

  // Telegram Mini App initData auth
  if (pathname === '/api/auth/telegram-webapp' && method === 'POST') {
    if (!BOT_TOKEN) {
      return sendJson(res, 503, { error: 'BOT_TOKEN is not configured on the server' });
    }
    const body = await readJsonBody(req);
    const verified = verifyTelegramWebAppInitData(body.initData, BOT_TOKEN);
    if (!verified.ok) return sendJson(res, 401, { error: verified.error });
    const user = upsertTelegramUser(verified.user);
    if (user.approvalStatus === 'pending') {
      void botService.notifyAdminsOfAccessRequest(user);
    }
    return issueSessionResponse(req, res, user);
  }

  // Telegram Login Widget auth
  if (pathname === '/api/auth/telegram-widget' && method === 'POST') {
    if (!BOT_TOKEN) {
      return sendJson(res, 503, { error: 'BOT_TOKEN is not configured on the server' });
    }
    const body = await readJsonBody(req);
    const verified = verifyTelegramWidgetAuth(body, BOT_TOKEN);
    if (!verified.ok) return sendJson(res, 401, { error: verified.error });
    const user = upsertTelegramUser(verified.user);
    if (user.approvalStatus === 'pending') {
      void botService.notifyAdminsOfAccessRequest(user);
    }
    return issueSessionResponse(req, res, user);
  }

  // Local development sign-in (strictly disabled unless ALLOW_DEV_LOGIN=true AND no BOT_TOKEN)
  if (pathname === '/api/auth/dev-login' && method === 'POST') {
    if (!ALLOW_DEV_LOGIN) {
      return sendJson(res, 404, { error: 'Not found' });
    }
    const body = await readJsonBody(req);
    const requested = String(body.role || 'user');
    const presets = {
      superadmin: {
        profile: {
          telegramId: 'dev-superadmin-1',
          firstName: 'Ebawak',
          lastName: '(Superadmin)',
          username: 'dev_superadmin',
        },
        role: 'superadmin',
        approval: 'approved',
      },
      admin: {
        profile: {
          telegramId: 'dev-admin-2',
          firstName: 'Hundaol',
          lastName: '(Admin)',
          username: 'dev_admin',
        },
        role: 'admin',
        approval: 'approved',
      },
      user: {
        profile: {
          telegramId: 'dev-user-3',
          firstName: 'Tolasa',
          lastName: '(Member)',
          username: 'dev_member',
        },
        role: 'user',
        approval: 'approved',
      },
      pending: {
        profile: {
          telegramId: 'dev-pending-4',
          firstName: 'Chaltu',
          lastName: '(Guest)',
          username: 'dev_guest',
        },
        role: 'user',
        approval: 'pending',
      },
    };
    const preset = presets[requested] || presets.user;
    const user = upsertTelegramUser(preset.profile, preset.role, true, preset.approval);
    return issueSessionResponse(req, res, user);
  }

  // Current user session (accessible even when pending/blocked so UI can show status screen)
  if (pathname === '/api/auth/me' && method === 'GET') {
    const ctx = requireAuth(req, res);
    if (!ctx) return;
    return sendJson(res, 200, {
      user: formatPublicUser(ctx.user, db.settings.defaultUserPermissions),
      defaultUserPermissions: db.settings.defaultUserPermissions,
      requireApproval: db.settings.requireApproval,
    });
  }

  // Allow pending user to re-notify admins (cooldown enforced)
  if (pathname === '/api/auth/request-access' && method === 'POST') {
    const ctx = requireAuth(req, res);
    if (!ctx) return;
    if (ctx.user.approvalStatus !== 'pending') {
      return sendJson(res, 200, {
        ok: true,
        notified: false,
        user: formatPublicUser(ctx.user, db.settings.defaultUserPermissions),
      });
    }
    const notified = await botService.notifyAdminsOfAccessRequest(ctx.user, false);
    return sendJson(res, 200, {
      ok: true,
      notified,
      user: formatPublicUser(ctx.user, db.settings.defaultUserPermissions),
    });
  }

  // Logout
  if (pathname === '/api/auth/logout' && method === 'POST') {
    const ctx = getAuthenticatedSession(req);
    if (ctx) {
      db.sessions = db.sessions.filter((s) => s.tokenHash !== ctx.tokenHash);
      persist();
    }
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': buildCookieHeader(req, '', 0) });
  }

  // Read plan for current user's isolated/assigned workspace
  if (pathname === '/api/plan' && method === 'GET') {
    const ctx = requireApprovedAuth(req, res);
    if (!ctx) return;
    const canSee =
      hasPermission(ctx.user, db.settings.defaultUserPermissions, 'view_overview') ||
      hasPermission(ctx.user, db.settings.defaultUserPermissions, 'view_activities') ||
      hasPermission(ctx.user, db.settings.defaultUserPermissions, 'view_budget') ||
      hasPermission(ctx.user, db.settings.defaultUserPermissions, 'share_summary') ||
      hasPermission(ctx.user, db.settings.defaultUserPermissions, 'export_data');
    if (!canSee) {
      return sendJson(res, 403, { error: 'No plan view permissions assigned to your account' });
    }
    const { workspaceId, plan } = ensureWorkspaceForUser(db, ctx.user);
    return sendJson(res, 200, { workspaceId, plan });
  }

  // Update plan metadata (title, organization, teamName, yearLabel, currencyLabel)
  if (pathname === '/api/plan/meta' && method === 'PATCH') {
    const ctx = requirePermission(req, res, 'edit_activity');
    if (!ctx) return;
    const { plan } = ensureWorkspaceForUser(db, ctx.user);
    const body = await readJsonBody(req);
    if (typeof body.teamName === 'string' && body.teamName.trim()) {
      plan.teamName = body.teamName.trim().slice(0, 80);
    }
    if (typeof body.organization === 'string' && body.organization.trim()) {
      plan.organization = body.organization.trim().slice(0, 120);
    }
    if (typeof body.title === 'string' && body.title.trim()) {
      plan.title = body.title.trim().slice(0, 200);
    }
    if (typeof body.yearLabel === 'string' && body.yearLabel.trim()) {
      plan.yearLabel = body.yearLabel.trim().slice(0, 16);
    }
    if (typeof body.currencyLabel === 'string' && body.currencyLabel.trim()) {
      plan.currencyLabel = body.currencyLabel.trim().slice(0, 20);
    }
    plan.updatedAt = new Date().toISOString();
    persist();
    return sendJson(res, 200, { plan });
  }

  // Create activity
  if (pathname === '/api/plan/activities' && method === 'POST') {
    const ctx = requirePermission(req, res, 'create_activity');
    if (!ctx) return;
    const { plan } = ensureWorkspaceForUser(db, ctx.user);
    if (plan.activities.length >= 500) {
      return sendJson(res, 400, { error: 'Maximum of 500 activities reached' });
    }
    const body = await readJsonBody(req);
    const nextOrder = plan.activities.reduce((m, a) => Math.max(m, a.order), 0) + 1;
    const parsed = sanitizeActivityInput({ ...body, id: undefined }, nextOrder);
    if (parsed.error) return sendJson(res, 400, { error: parsed.error });
    plan.activities.push(parsed.activity);
    plan.updatedAt = new Date().toISOString();
    persist();
    return sendJson(res, 201, { plan, activity: parsed.activity });
  }

  // Match /api/plan/activities/:id(/progress|/cost)
  const actMatch = pathname.match(/^\/api\/plan\/activities\/([^/]+)(\/progress|\/cost)?$/);
  if (actMatch) {
    const activityId = decodeURIComponent(actMatch[1]);
    const subRoute = actMatch[2] || '';

    if (subRoute === '/progress' && method === 'PATCH') {
      const ctx = requirePermission(req, res, 'track_progress');
      if (!ctx) return;
      const { plan } = ensureWorkspaceForUser(db, ctx.user);
      const existing = plan.activities.find((a) => a.id === activityId);
      if (!existing) return sendJson(res, 404, { error: 'Activity not found' });
      const body = await readJsonBody(req);
      const delta = Number(body.delta ?? 0);
      if (!Number.isFinite(delta)) return sendJson(res, 400, { error: 'Invalid delta' });
      existing.completedCount = Math.min(
        existing.quantity,
        Math.max(0, existing.completedCount + Math.round(delta))
      );
      plan.updatedAt = new Date().toISOString();
      persist();
      return sendJson(res, 200, { plan, activity: existing });
    }

    if (subRoute === '/cost' && method === 'PATCH') {
      const ctx = requirePermission(req, res, 'edit_budget');
      if (!ctx) return;
      const { plan } = ensureWorkspaceForUser(db, ctx.user);
      const existing = plan.activities.find((a) => a.id === activityId);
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
      plan.updatedAt = new Date().toISOString();
      persist();
      return sendJson(res, 200, { plan, activity: existing });
    }

    if (!subRoute && method === 'PATCH') {
      const ctx = requireApprovedAuth(req, res);
      if (!ctx) return;
      const { plan } = ensureWorkspaceForUser(db, ctx.user);
      const existing = plan.activities.find((a) => a.id === activityId);
      if (!existing) return sendJson(res, 404, { error: 'Activity not found' });
      const body = await readJsonBody(req);

      const canEdit = hasPermission(ctx.user, db.settings.defaultUserPermissions, 'edit_activity');
      const canBudget = hasPermission(ctx.user, db.settings.defaultUserPermissions, 'edit_budget');
      const canProgress = hasPermission(ctx.user, db.settings.defaultUserPermissions, 'track_progress');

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
            }
          : {}),
        ...(canEdit || canProgress
          ? { completedCount: body.completedCount ?? existing.completedCount }
          : {}),
        ...(canEdit || canBudget
          ? {
              plannedCost: body.plannedCost !== undefined ? body.plannedCost : existing.plannedCost,
              actualCost: body.actualCost !== undefined ? body.actualCost : existing.actualCost,
            }
          : {}),
      };

      const parsed = sanitizeActivityInput(merged, existing.order);
      if (parsed.error) return sendJson(res, 400, { error: parsed.error });
      parsed.activity.id = existing.id;
      parsed.activity.order = existing.order;

      plan.activities = plan.activities.map((a) =>
        a.id === existing.id ? parsed.activity : a
      );
      plan.updatedAt = new Date().toISOString();
      persist();
      return sendJson(res, 200, { plan, activity: parsed.activity });
    }

    if (!subRoute && method === 'DELETE') {
      const ctx = requirePermission(req, res, 'delete_activity');
      if (!ctx) return;
      const { plan } = ensureWorkspaceForUser(db, ctx.user);
      const existing = plan.activities.find((a) => a.id === activityId);
      if (!existing) return sendJson(res, 404, { error: 'Activity not found' });
      plan.activities = plan.activities
        .filter((a) => a.id !== activityId)
        .sort((a, b) => a.order - b.order)
        .map((a, idx) => ({ ...a, order: idx + 1 }));
      plan.updatedAt = new Date().toISOString();
      persist();
      return sendJson(res, 200, { plan });
    }
  }

  // Import Excel/CSV activities into current user's workspace
  if (pathname === '/api/plan/import' && method === 'POST') {
    const ctx = requirePermission(req, res, 'import_data');
    if (!ctx) return;
    const { plan } = ensureWorkspaceForUser(db, ctx.user);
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
      plan.title = body.title.trim().slice(0, 240);
    }
    plan.sourceFileName = 'Imported spreadsheet';
    plan.activities = sanitized;
    plan.updatedAt = new Date().toISOString();
    persist();
    return sendJson(res, 200, { plan });
  }

  // Reset current user's workspace
  if (pathname === '/api/plan/reset' && method === 'POST') {
    const ctx = requirePermission(req, res, 'reset_plan');
    if (!ctx) return;
    const { workspaceId, plan: currentPlan } = ensureWorkspaceForUser(db, ctx.user);
    if (workspaceId === SHARED_WORKSPACE_ID) {
      db.workspaces[workspaceId] = createInitialPlan();
    } else {
      db.workspaces[workspaceId] = createBlankPlan({
        teamName: currentPlan.teamName,
        organization: currentPlan.organization,
        yearLabel: currentPlan.yearLabel,
        currencyLabel: currentPlan.currencyLabel,
      });
    }
    persist();
    return sendJson(res, 200, { plan: db.workspaces[workspaceId] });
  }

  // Admin: list users, approval queue, & settings
  if (pathname === '/api/admin/users' && method === 'GET') {
    const ctx = requireRole(req, res, 'admin');
    if (!ctx) return;
    const statusOrder = { pending: 0, approved: 1, blocked: 2 };
    const sorted = [...db.users].sort((a, b) => {
      const sDiff = (statusOrder[a.approvalStatus] ?? 9) - (statusOrder[b.approvalStatus] ?? 9);
      if (sDiff !== 0) return sDiff;
      const rDiff = (ROLE_RANK[b.role] || 0) - (ROLE_RANK[a.role] || 0);
      if (rDiff !== 0) return rDiff;
      return a.firstName.localeCompare(b.firstName);
    });
    return sendJson(res, 200, {
      users: sorted.map((u) => formatPublicUser(u, db.settings.defaultUserPermissions)),
      defaultUserPermissions: db.settings.defaultUserPermissions,
      requireApproval: db.settings.requireApproval,
      allPermissions: ALL_PERMISSIONS,
    });
  }

  // Admin: update global bot approval gate setting
  if (pathname === '/api/admin/settings' && method === 'PATCH') {
    const ctx = requireRole(req, res, 'admin');
    if (!ctx) return;
    const body = await readJsonBody(req);
    if (typeof body.requireApproval === 'boolean') {
      db.settings.requireApproval = body.requireApproval;
    }
    persist();
    return sendJson(res, 200, { requireApproval: db.settings.requireApproval });
  }

  // Admin: update default permissions for shared-plan standard users
  if (pathname === '/api/admin/default-permissions' && method === 'PATCH') {
    const ctx = requireRole(req, res, 'admin');
    if (!ctx) return;
    const body = await readJsonBody(req);
    db.settings.defaultUserPermissions = sanitizePermissions(body.permissions);
    persist();
    return sendJson(res, 200, {
      defaultUserPermissions: db.settings.defaultUserPermissions,
      users: db.users.map((u) => formatPublicUser(u, db.settings.defaultUserPermissions)),
    });
  }

  // Admin: approve / block user & assign workspace mode ('own' | 'shared')
  const approvalMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)\/approval$/);
  if (approvalMatch && method === 'PATCH') {
    const ctx = requireRole(req, res, 'admin');
    if (!ctx) return;
    const targetId = decodeURIComponent(approvalMatch[1]);
    const target = db.users.find((u) => u.telegramId === targetId);
    if (!target) return sendJson(res, 404, { error: 'User not found' });

    const body = await readJsonBody(req);
    const nextStatus = isValidApprovalStatus(body.status) ? body.status : target.approvalStatus;
    const nextMode =
      body.workspaceMode && isValidWorkspaceMode(body.workspaceMode)
        ? body.workspaceMode
        : target.workspaceMode;

    if (SUPERADMIN_IDS.has(target.telegramId) && nextStatus !== 'approved') {
      return sendJson(res, 400, { error: 'Cannot block an environment-configured superadmin' });
    }
    if (target.role === 'superadmin' && nextStatus !== 'approved') {
      const activeSuperadmins = db.users.filter(
        (u) => u.role === 'superadmin' && u.approvalStatus === 'approved'
      ).length;
      if (activeSuperadmins <= 1) {
        return sendJson(res, 400, { error: 'Cannot block the last active superadmin' });
      }
    }

    const updated = setUserApproval(targetId, nextStatus, nextMode, ctx.user.telegramId);
    if (body.status === 'approved' || body.status === 'blocked') {
      void botService.notifyUserAccessChanged(updated);
    }
    return sendJson(res, 200, {
      user: formatPublicUser(updated, db.settings.defaultUserPermissions),
    });
  }

  // Superadmin: update a user's role
  const roleMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)\/role$/);
  if (roleMatch && method === 'PATCH') {
    const ctx = requireRole(req, res, 'superadmin');
    if (!ctx) return;
    const targetId = decodeURIComponent(roleMatch[1]);
    const target = db.users.find((u) => u.telegramId === targetId);
    if (!target) return sendJson(res, 404, { error: 'User not found' });

    const body = await readJsonBody(req);
    if (!isValidRole(body.role)) return sendJson(res, 400, { error: 'Invalid role' });
    if (SUPERADMIN_IDS.has(target.telegramId) && body.role !== 'superadmin') {
      return sendJson(res, 400, { error: 'Cannot demote an environment-configured superadmin' });
    }
    if (target.role === 'superadmin' && body.role !== 'superadmin') {
      const superadminCount = db.users.filter((u) => u.role === 'superadmin').length;
      if (superadminCount <= 1) {
        return sendJson(res, 400, { error: 'Cannot demote the last remaining superadmin' });
      }
    }

    target.role = body.role;
    if (body.role !== 'user') {
      target.customPermissions = null;
      target.approvalStatus = 'approved';
      target.workspaceMode = 'shared';
    }
    persist();
    return sendJson(res, 200, {
      user: formatPublicUser(target, db.settings.defaultUserPermissions),
    });
  }

  // Admin / Superadmin: update per-user feature permissions (shared workspace users)
  const permMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)\/permissions$/);
  if (permMatch && method === 'PATCH') {
    const ctx = requireRole(req, res, 'admin');
    if (!ctx) return;
    const targetId = decodeURIComponent(permMatch[1]);
    const target = db.users.find((u) => u.telegramId === targetId);
    if (!target) return sendJson(res, 404, { error: 'User not found' });

    if (target.role !== 'user') {
      return sendJson(res, 400, {
        error: 'Admins and superadmins automatically have access to all features',
      });
    }

    const body = await readJsonBody(req);
    if (body.permissions === null) {
      target.customPermissions = null;
    } else if (Array.isArray(body.permissions)) {
      target.customPermissions = sanitizePermissions(body.permissions);
    } else {
      return sendJson(res, 400, { error: 'permissions must be an array or null' });
    }

    persist();
    return sendJson(res, 200, {
      user: formatPublicUser(target, db.settings.defaultUserPermissions),
    });
  }

  return sendJson(res, 404, { error: 'API endpoint not found' });
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname;
  const method = (req.method || 'GET').toUpperCase();

  try {
    if (pathname.startsWith('/api/')) {
      await handleApi(req, res, pathname, method);
      return;
    }
    serveStatic(req, res, pathname);
  } catch (err) {
    console.error(`[${method} ${pathname}]`, err);
    if (!res.headersSent) {
      const msg = err instanceof Error ? err.message : 'Internal server error';
      const status = msg === 'Invalid JSON body' ? 400 : msg === 'Payload too large' ? 413 : 500;
      sendJson(res, status, { error: msg });
    }
  }
});

server.listen(PORT, () => {
  console.log(`Plan Tracker server running on http://localhost:${PORT}`);
  console.log(`  Telegram verification: ${BOT_TOKEN ? 'ENABLED' : 'NOT SET (configure BOT_TOKEN)'}`);
  console.log(`  Telegram Login Widget: ${BOT_TOKEN && BOT_USERNAME ? `@${BOT_USERNAME}` : 'NOT SET (configure BOT_USERNAME)'}`);
  console.log(`  Approval gate:         ${db.settings.requireApproval ? 'ON (bot/admin approval required)' : 'OFF'}`);
  console.log(`  Local dev login mode:  ${ALLOW_DEV_LOGIN ? 'ENABLED (no BOT_TOKEN)' : 'DISABLED'}`);
  if (BOT_TOKEN && !DISABLE_BOT_POLLER) {
    void botService.startPolling();
  }
});
