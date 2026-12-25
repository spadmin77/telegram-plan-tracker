import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from 'redis';
import {
  DEFAULT_USER_PERMISSIONS,
  generateInviteCode,
  isValidCreatorStatus,
  isValidMemberStatus,
  isValidPlanRole,
  resolveMembershipPermissions,
  sanitizeUserPermissions,
} from './permissions.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DATA_DIR = path.join(__dirname, 'data');
const REDIS_DB_KEY = process.env.REDIS_DB_KEY || 'plan_tracker:db:v2';
const LEGACY_REDIS_DB_KEY = 'plan_tracker:db:v1';

// Cache TCP Redis client across warm serverless invocations
const tcpClientCache = new Map();

export function createEmptyDb() {
  return {
    version: 2,
    plans: {},
    memberships: [],
    users: [],
    sessions: [],
  };
}

function normalizeUser(user) {
  const isSuperadmin = Boolean(user.isSuperadmin || user.role === 'superadmin');
  let creatorStatus = isValidCreatorStatus(user.creatorStatus) ? user.creatorStatus : 'none';
  if (isSuperadmin) creatorStatus = 'approved';

  const now = new Date().toISOString();
  return {
    telegramId: String(user.telegramId),
    firstName: String(user.firstName || 'User'),
    lastName: String(user.lastName || ''),
    username: String(user.username || ''),
    photoUrl: String(user.photoUrl || ''),
    isSuperadmin,
    creatorStatus,
    creatorRequestedAt: user.creatorRequestedAt || null,
    creatorApprovedAt: user.creatorApprovedAt || (creatorStatus === 'approved' ? user.createdAt || now : null),
    creatorApprovedBy: user.creatorApprovedBy || null,
    lastCreatorNotifiedAt: Number(user.lastCreatorNotifiedAt || 0),
    isDevAccount: Boolean(user.isDevAccount),
    createdAt: user.createdAt || now,
    lastLoginAt: user.lastLoginAt || now,
  };
}

function normalizeMembership(m) {
  const role = isValidPlanRole(m.role) ? m.role : 'member';
  const status = isValidMemberStatus(m.status) ? m.status : 'pending';
  const now = new Date().toISOString();
  return {
    planId: String(m.planId),
    userId: String(m.userId),
    role,
    status,
    customPermissions: Array.isArray(m.customPermissions)
      ? sanitizeUserPermissions(m.customPermissions)
      : null,
    requestedAt: m.requestedAt || now,
    approvedAt: m.approvedAt || (status === 'approved' ? now : null),
    approvedBy: m.approvedBy || null,
    lastNotifiedAt: Number(m.lastNotifiedAt || 0),
  };
}

function normalizePlan(planId, rawPlan) {
  const now = new Date().toISOString();
  const teamName = String(rawPlan?.teamName || 'My Plan').trim().slice(0, 80) || 'My Plan';
  const yearLabel = String(rawPlan?.yearLabel || new Date().getFullYear()).trim().slice(0, 16);
  const organization = String(rawPlan?.organization || '').trim().slice(0, 120);
  return {
    id: String(rawPlan?.id || planId),
    version: 1,
    title:
      String(rawPlan?.title || '').trim().slice(0, 200) ||
      (organization ? `${organization} — ${teamName} (${yearLabel})` : `${teamName} (${yearLabel})`),
    organization,
    teamName,
    yearLabel,
    sourceFileName: String(rawPlan?.sourceFileName || ''),
    currencyLabel: String(rawPlan?.currencyLabel || 'ETB').trim().slice(0, 20) || 'ETB',
    creatorId: String(rawPlan?.creatorId || ''),
    inviteCode: String(rawPlan?.inviteCode || generateInviteCode()),
    parentPlanId: rawPlan?.parentPlanId ? String(rawPlan.parentPlanId) : null,
    allowSubPlans: Boolean(rawPlan?.allowSubPlans) && !rawPlan?.parentPlanId,
    linkedChatId: rawPlan?.linkedChatId ? String(rawPlan.linkedChatId) : null,
    linkedChatTitle: String(rawPlan?.linkedChatTitle || '').slice(0, 120),
    linkedChatType: String(rawPlan?.linkedChatType || '').slice(0, 20),
    linkedMessageId:
      typeof rawPlan?.linkedMessageId === 'number' && Number.isFinite(rawPlan.linkedMessageId)
        ? rawPlan.linkedMessageId
        : null,
    urgentAnnouncement: String(rawPlan?.urgentAnnouncement || '').slice(0, 1000),
    announcementUpdatedAt: rawPlan?.announcementUpdatedAt || null,
    contributionReminder: {
      enabled: Boolean(rawPlan?.contributionReminder?.enabled),
      collectionDay:
        Number.isInteger(Number(rawPlan?.contributionReminder?.collectionDay)) &&
        Number(rawPlan?.contributionReminder?.collectionDay) >= 1 &&
        Number(rawPlan?.contributionReminder?.collectionDay) <= 28
          ? Number(rawPlan.contributionReminder.collectionDay)
          : null,
      customDate: /^\d{4}-\d{2}-\d{2}$/.test(String(rawPlan?.contributionReminder?.customDate || ''))
        ? String(rawPlan.contributionReminder.customDate)
        : '',
      message: String(rawPlan?.contributionReminder?.message || '').slice(0, 600),
      lastSentDate: String(rawPlan?.contributionReminder?.lastSentDate || '').slice(0, 10),
    },
    defaultMemberPermissions: Array.isArray(rawPlan?.defaultMemberPermissions)
      ? sanitizeUserPermissions(rawPlan.defaultMemberPermissions)
      : [...DEFAULT_USER_PERMISSIONS],
    createdAt: rawPlan?.createdAt || now,
    updatedAt: rawPlan?.updatedAt || now,
    activities: Array.isArray(rawPlan?.activities) ? rawPlan.activities : [],
  };
}

function migrateLegacyV1(parsed) {
  const db = createEmptyDb();
  const rawUsers = Array.isArray(parsed.users) ? parsed.users : [];
  const defaultPerms = Array.isArray(parsed.settings?.defaultUserPermissions)
    ? sanitizeUserPermissions(parsed.settings.defaultUserPermissions)
    : [...DEFAULT_USER_PERMISSIONS];

  const firstSuper = rawUsers.find((u) => u.role === 'superadmin');
  const migratedCreatorId = firstSuper ? String(firstSuper.telegramId) : '';

  db.users = rawUsers.map((u) =>
    normalizeUser({
      ...u,
      isSuperadmin: u.role === 'superadmin',
      creatorStatus:
        u.role === 'superadmin' || u.role === 'admin' || u.workspaceMode === 'own'
          ? 'approved'
          : 'none',
    })
  );
  db.sessions = Array.isArray(parsed.sessions) ? parsed.sessions : [];

  const workspaces = parsed.workspaces && typeof parsed.workspaces === 'object' ? parsed.workspaces : {};
  for (const [wsId, wsPlan] of Object.entries(workspaces)) {
    const hasActivities = Array.isArray(wsPlan?.activities) && wsPlan.activities.length > 0;
    const isLegacyShared = wsId === 'ws-shared' || wsId === 'ws-beriyaansii';

    if (isLegacyShared) {
      if (!hasActivities && rawUsers.length === 0) continue;
      const planId = 'p_default';
      db.plans[planId] = normalizePlan(planId, {
        ...wsPlan,
        id: planId,
        creatorId: migratedCreatorId,
        defaultMemberPermissions: defaultPerms,
      });
      for (const u of rawUsers) {
        if (u.workspaceMode === 'own' && u.role === 'user') continue;
        const planRole =
          u.role === 'superadmin' ? 'owner' : u.role === 'admin' ? 'admin' : 'member';
        const status =
          u.approvalStatus === 'blocked'
            ? 'blocked'
            : u.approvalStatus === 'pending'
              ? 'pending'
              : 'approved';
        db.memberships.push(
          normalizeMembership({
            planId,
            userId: u.telegramId,
            role: planRole,
            status,
            customPermissions: u.customPermissions ?? null,
          })
        );
      }
    } else if (wsId.startsWith('ws-')) {
      const ownerId = wsId.slice(3);
      const planId = `p_${ownerId.slice(0, 8)}`;
      db.plans[planId] = normalizePlan(planId, {
        ...wsPlan,
        id: planId,
        creatorId: ownerId,
        defaultMemberPermissions: defaultPerms,
      });
      db.memberships.push(
        normalizeMembership({
          planId,
          userId: ownerId,
          role: 'owner',
          status: 'approved',
        })
      );
    }
  }

  return db;
}

export function normalizeDb(parsed) {
  if (!parsed || typeof parsed !== 'object') return createEmptyDb();
  if (parsed.version === 2 && parsed.plans && typeof parsed.plans === 'object') {
    const plans = {};
    for (const [id, p] of Object.entries(parsed.plans)) {
      if (p && typeof p === 'object') {
        plans[id] = normalizePlan(id, p);
      }
    }
    return {
      version: 2,
      plans,
      memberships: Array.isArray(parsed.memberships)
        ? parsed.memberships.filter((m) => m && plans[m.planId]).map(normalizeMembership)
        : [],
      users: Array.isArray(parsed.users) ? parsed.users.map(normalizeUser) : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    };
  }
  return migrateLegacyV1(parsed);
}

export function getRedisConfig(env = process.env) {
  const directUrl = (env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL || '').trim();
  const directToken = (env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN || '').trim();
  if (directUrl && directToken) {
    return { url: directUrl.replace(/\/+$/, ''), token: directToken };
  }
  for (const [key, val] of Object.entries(env)) {
    const url = typeof val === 'string' ? val.trim() : '';
    if (!url) continue;
    if (key.endsWith('_UPSTASH_REDIS_REST_URL') || key.endsWith('_KV_REST_API_URL')) {
      const tokenKey = `${key.slice(0, -'_URL'.length)}_TOKEN`;
      const token = (env[tokenKey] || '').trim();
      if (token) return { url: url.replace(/\/+$/, ''), token };
    }
  }
  return null;
}

export function getTcpRedisUrl(env = process.env) {
  const direct = (env.REDIS_URL || env.KV_URL || '').trim();
  if (direct.startsWith('redis://') || direct.startsWith('rediss://')) {
    return direct;
  }
  for (const [key, val] of Object.entries(env)) {
    if (typeof val !== 'string') continue;
    const trimmed = val.trim();
    if (!trimmed.startsWith('redis://') && !trimmed.startsWith('rediss://')) continue;
    if (key.endsWith('_REDIS_URL') || key.endsWith('_KV_URL')) {
      return trimmed;
    }
  }
  return null;
}

export function getStorageMode(env = process.env) {
  if (getRedisConfig(env)) return 'redis';
  if (getTcpRedisUrl(env)) return 'redis-tcp';
  if (env.VERCEL === '1') return 'unconfigured';
  return 'file';
}

async function getConnectedTcpClient(url) {
  const cached = tcpClientCache.get(url);
  if (cached) {
    const client = await cached.catch(() => null);
    if (client && client.isOpen) return client;
    tcpClientCache.delete(url);
  }
  const promise = (async () => {
    const client = createClient({
      url,
      socket: {
        connectTimeout: 6000,
        reconnectStrategy: (retries) => {
          if (retries > 2) return new Error('Redis reconnect limit reached');
          return 250;
        },
      },
    });
    client.on('error', (err) => {
      console.error('Redis TCP error:', err.message);
    });
    await client.connect();
    return client;
  })();

  tcpClientCache.set(url, promise);
  try {
    return await promise;
  } catch (err) {
    tcpClientCache.delete(url);
    throw err;
  }
}

export function createStore({ env = process.env, fetchImpl = fetch } = {}) {
  const restRedis = getRedisConfig(env);
  const tcpRedisUrl = restRedis ? null : getTcpRedisUrl(env);
  const mode = getStorageMode(env);
  const dataDir = env.DATA_DIR || DEFAULT_DATA_DIR;
  const dbPath = path.join(dataDir, 'db.json');

  async function redisRestCommand(command) {
    const res = await fetchImpl(restRedis.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${restRedis.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(command),
    });
    if (!res.ok) {
      throw new Error(`Redis REST error (${res.status})`);
    }
    const data = await res.json();
    if (data.error) {
      throw new Error(`Redis command error: ${data.error}`);
    }
    return data.result;
  }

  async function ping() {
    if (mode === 'redis') {
      await redisRestCommand(['PING']);
      return true;
    }
    if (mode === 'redis-tcp') {
      const client = await getConnectedTcpClient(tcpRedisUrl);
      await client.ping();
      return true;
    }
    if (mode === 'file') return true;
    return false;
  }

  async function loadFromRaw(rawGetter) {
    let raw = await rawGetter(REDIS_DB_KEY);
    if (!raw && REDIS_DB_KEY !== LEGACY_REDIS_DB_KEY) {
      raw = await rawGetter(LEGACY_REDIS_DB_KEY);
    }
    if (!raw) {
      const fresh = createEmptyDb();
      await save(fresh);
      return fresh;
    }
    try {
      const normalized = normalizeDb(typeof raw === 'string' ? JSON.parse(raw) : raw);
      return normalized;
    } catch {
      const fresh = createEmptyDb();
      await save(fresh);
      return fresh;
    }
  }

  async function load() {
    if (mode === 'redis') {
      return loadFromRaw((key) => redisRestCommand(['GET', key]));
    }
    if (mode === 'redis-tcp') {
      const client = await getConnectedTcpClient(tcpRedisUrl);
      return loadFromRaw((key) => client.get(key));
    }
    if (mode === 'unconfigured') {
      const err = new Error(
        'Persistent storage is not configured on Vercel. Connect Redis (REDIS_URL / KV_REST_API_URL / UPSTASH_REDIS_REST_URL).'
      );
      err.statusCode = 503;
      throw err;
    }
    fs.mkdirSync(dataDir, { recursive: true });
    if (!fs.existsSync(dbPath)) {
      const fresh = createEmptyDb();
      await save(fresh);
      return fresh;
    }
    try {
      const raw = fs.readFileSync(dbPath, 'utf8');
      return normalizeDb(JSON.parse(raw));
    } catch {
      const fresh = createEmptyDb();
      await save(fresh);
      return fresh;
    }
  }

  async function save(db) {
    pruneExpiredSessions(db);
    const serialized = JSON.stringify(db);
    if (mode === 'redis') {
      await redisRestCommand(['SET', REDIS_DB_KEY, serialized]);
      return;
    }
    if (mode === 'redis-tcp') {
      const client = await getConnectedTcpClient(tcpRedisUrl);
      await client.set(REDIS_DB_KEY, serialized);
      return;
    }
    if (mode === 'unconfigured') {
      const err = new Error('Persistent storage is not configured on Vercel.');
      err.statusCode = 503;
      throw err;
    }
    fs.mkdirSync(dataDir, { recursive: true });
    const tmpPath = `${dbPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
    fs.renameSync(tmpPath, dbPath);
  }

  return { mode, ping, load, save };
}

export function pruneExpiredSessions(db) {
  const now = Date.now();
  const before = db.sessions.length;
  db.sessions = db.sessions.filter((s) => s.expiresAt > now);
  return db.sessions.length !== before;
}

export function formatPublicUser(user) {
  return {
    telegramId: user.telegramId,
    firstName: user.firstName,
    lastName: user.lastName || '',
    username: user.username || '',
    photoUrl: user.photoUrl || '',
    isSuperadmin: Boolean(user.isSuperadmin),
    creatorStatus: isValidCreatorStatus(user.creatorStatus) ? user.creatorStatus : 'none',
    isDevAccount: Boolean(user.isDevAccount),
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
    creatorRequestedAt: user.creatorRequestedAt || null,
    creatorApprovedAt: user.creatorApprovedAt || null,
  };
}

export function computePlanBudget(plan) {
  let total = 0;
  for (const a of Array.isArray(plan?.activities) ? plan.activities : []) {
    if (typeof a?.plannedCost === 'number' && Number.isFinite(a.plannedCost) && a.plannedCost > 0) {
      total += a.plannedCost;
    }
  }
  return Math.round(total);
}

export function formatPlanSummary(plan, membership) {
  const isAdmin = membership.status === 'approved' && (membership.role === 'owner' || membership.role === 'admin');
  return {
    id: plan.id,
    teamName: plan.teamName,
    organization: plan.organization,
    title: plan.title,
    yearLabel: plan.yearLabel,
    currencyLabel: plan.currencyLabel,
    activityCount: Array.isArray(plan.activities) ? plan.activities.length : 0,
    totalPlannedBudget: computePlanBudget(plan),
    parentPlanId: plan.parentPlanId || null,
    allowSubPlans: Boolean(plan.allowSubPlans) && !plan.parentPlanId,
    linkedChatTitle: plan.linkedChatTitle || '',
    linkedChatType: plan.linkedChatType || '',
    role: membership.role,
    status: membership.status,
    effectivePermissions: resolveMembershipPermissions(membership, plan.defaultMemberPermissions),
    ...(isAdmin ? { inviteCode: plan.inviteCode, linkedChatId: plan.linkedChatId || null } : {}),
  };
}

export function formatPlanForMember(plan, membership) {
  const isAdmin = membership.status === 'approved' && (membership.role === 'owner' || membership.role === 'admin');
  const { inviteCode, defaultMemberPermissions, linkedChatId, linkedMessageId, ...rest } = plan;
  const activities = isAdmin
    ? rest.activities
    : (Array.isArray(rest.activities) ? rest.activities : []).map((act) => {
        if (!act?.attendanceRecords || typeof act.attendanceRecords !== 'object') return act;
        const ownRecords = {};
        for (const [dateKey, entries] of Object.entries(act.attendanceRecords)) {
          if (entries && typeof entries === 'object' && entries[membership.userId]) {
            ownRecords[dateKey] = { [membership.userId]: entries[membership.userId] };
          }
        }
        return { ...act, attendanceRecords: ownRecords };
      });
  return {
    ...rest,
    activities,
    parentPlanId: plan.parentPlanId || null,
    allowSubPlans: Boolean(plan.allowSubPlans) && !plan.parentPlanId,
    linkedChatTitle: plan.linkedChatTitle || '',
    linkedChatType: plan.linkedChatType || '',
    role: membership.role,
    ...(isAdmin ? { inviteCode, defaultMemberPermissions, linkedChatId: linkedChatId || null } : {}),
  };
}

export function formatPlanMember(membership, user, plan) {
  return {
    telegramId: membership.userId,
    firstName: user?.firstName || 'User',
    lastName: user?.lastName || '',
    username: user?.username || '',
    photoUrl: user?.photoUrl || '',
    role: membership.role,
    status: membership.status,
    customPermissions: Array.isArray(membership.customPermissions)
      ? sanitizeUserPermissions(membership.customPermissions)
      : null,
    effectivePermissions: resolveMembershipPermissions(membership, plan.defaultMemberPermissions),
    requestedAt: membership.requestedAt,
    approvedAt: membership.approvedAt,
  };
}

export function countPendingForUserPlans(db, userId) {
  const adminPlanIds = new Set(
    db.memberships
      .filter((m) => m.userId === userId && m.status === 'approved' && (m.role === 'owner' || m.role === 'admin'))
      .map((m) => m.planId)
  );
  const byPlan = {};
  for (const m of db.memberships) {
    if (m.status === 'pending' && adminPlanIds.has(m.planId)) {
      byPlan[m.planId] = (byPlan[m.planId] || 0) + 1;
    }
  }
  return byPlan;
}
