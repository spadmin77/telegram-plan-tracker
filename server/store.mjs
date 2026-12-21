import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_USER_PERMISSIONS,
  SHARED_WORKSPACE_ID,
  createBlankPlan,
  createInitialPlan,
  isValidApprovalStatus,
  isValidWorkspaceMode,
  resolveEffectivePermissions,
  sanitizePermissions,
} from './permissions.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DATA_DIR = path.join(__dirname, 'data');
const REDIS_DB_KEY = process.env.REDIS_DB_KEY || 'plan_tracker:db:v1';

export function createEmptyDb() {
  return {
    workspaces: {
      [SHARED_WORKSPACE_ID]: createInitialPlan(),
    },
    settings: {
      defaultUserPermissions: [...DEFAULT_USER_PERMISSIONS],
      requireApproval: true,
    },
    users: [],
    sessions: [],
  };
}

function normalizeUser(user) {
  const approvalStatus = isValidApprovalStatus(user.approvalStatus)
    ? user.approvalStatus
    : 'approved';
  const workspaceMode = isValidWorkspaceMode(user.workspaceMode)
    ? user.workspaceMode
    : 'shared';
  return {
    ...user,
    approvalStatus,
    workspaceMode:
      user.role === 'admin' || user.role === 'superadmin' ? 'shared' : workspaceMode,
    requestedAt: user.requestedAt || user.createdAt || new Date().toISOString(),
    approvedAt: user.approvedAt || (approvalStatus === 'approved' ? user.createdAt : null),
    approvedBy: user.approvedBy || null,
    lastNotifiedAt: Number(user.lastNotifiedAt || 0),
  };
}

export function normalizeDb(parsed) {
  if (!parsed || typeof parsed !== 'object') return createEmptyDb();
  const workspaces =
    parsed.workspaces && typeof parsed.workspaces === 'object' ? { ...parsed.workspaces } : {};
  if (
    !workspaces[SHARED_WORKSPACE_ID] ||
    !Array.isArray(workspaces[SHARED_WORKSPACE_ID].activities)
  ) {
    workspaces[SHARED_WORKSPACE_ID] =
      parsed.plan && Array.isArray(parsed.plan.activities) ? parsed.plan : createInitialPlan();
  }

  return {
    workspaces,
    settings: {
      defaultUserPermissions: Array.isArray(parsed.settings?.defaultUserPermissions)
        ? sanitizePermissions(parsed.settings.defaultUserPermissions)
        : [...DEFAULT_USER_PERMISSIONS],
      requireApproval:
        typeof parsed.settings?.requireApproval === 'boolean'
          ? parsed.settings.requireApproval
          : true,
    },
    users: Array.isArray(parsed.users) ? parsed.users.map(normalizeUser) : [],
    sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
  };
}

export function getRedisConfig(env = process.env) {
  const directUrl = (env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL || '').trim();
  const directToken = (env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN || '').trim();
  if (directUrl && directToken) {
    return { url: directUrl.replace(/\/+$/, ''), token: directToken };
  }

  // Support custom-prefixed Vercel Marketplace Redis integrations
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

export function hasTcpOnlyRedisEnv(env = process.env) {
  return Object.entries(env).some(
    ([key, val]) =>
      typeof val === 'string' &&
      val.trim().length > 0 &&
      (key === 'REDIS_URL' || key === 'KV_URL' || key.endsWith('_REDIS_URL') || key.endsWith('_KV_URL'))
  );
}

export function getStorageMode(env = process.env) {
  if (getRedisConfig(env)) return 'redis';
  if (env.VERCEL === '1') return 'unconfigured';
  return 'file';
}

export function createStore({ env = process.env, fetchImpl = fetch } = {}) {
  const redis = getRedisConfig(env);
  const mode = getStorageMode(env);
  const dataDir = env.DATA_DIR || DEFAULT_DATA_DIR;
  const dbPath = path.join(dataDir, 'db.json');

  async function redisCommand(command) {
    const res = await fetchImpl(redis.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${redis.token}`,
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

  async function load() {
    if (mode === 'redis') {
      const raw = await redisCommand(['GET', REDIS_DB_KEY]);
      if (!raw) {
        const fresh = createEmptyDb();
        await save(fresh);
        return fresh;
      }
      try {
        return normalizeDb(typeof raw === 'string' ? JSON.parse(raw) : raw);
      } catch {
        const fresh = createEmptyDb();
        await save(fresh);
        return fresh;
      }
    }

    if (mode === 'unconfigured') {
      const err = new Error(
        'Persistent storage is not configured on Vercel. Connect Upstash Redis (KV_REST_API_URL / KV_REST_API_TOKEN or UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN).'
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
      await redisCommand(['SET', REDIS_DB_KEY, serialized]);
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

  return { mode, load, save };
}

export function pruneExpiredSessions(db) {
  const now = Date.now();
  const before = db.sessions.length;
  db.sessions = db.sessions.filter((s) => s.expiresAt > now);
  return db.sessions.length !== before;
}

export function getWorkspaceIdForUser(user) {
  if (user.role === 'superadmin' || user.role === 'admin' || user.workspaceMode === 'shared') {
    return SHARED_WORKSPACE_ID;
  }
  return `ws-${user.telegramId}`;
}

export function ensureWorkspaceForUser(db, user) {
  const wsId = getWorkspaceIdForUser(user);
  if (!db.workspaces[wsId]) {
    const teamLabel = user.firstName ? `${user.firstName}'s Plan` : 'My Plan';
    db.workspaces[wsId] = createBlankPlan({
      teamName: teamLabel,
      organization: teamLabel,
      yearLabel: String(new Date().getFullYear()),
      currencyLabel: 'ETB',
    });
  }
  return { workspaceId: wsId, plan: db.workspaces[wsId] };
}

export function formatPublicUser(user, defaultUserPermissions) {
  const approvalStatus = isValidApprovalStatus(user.approvalStatus)
    ? user.approvalStatus
    : 'pending';
  const workspaceMode =
    user.role === 'admin' || user.role === 'superadmin'
      ? 'shared'
      : isValidWorkspaceMode(user.workspaceMode)
        ? user.workspaceMode
        : 'own';

  return {
    telegramId: user.telegramId,
    firstName: user.firstName,
    lastName: user.lastName || '',
    username: user.username || '',
    photoUrl: user.photoUrl || '',
    role: user.role,
    approvalStatus,
    workspaceMode,
    customPermissions: Array.isArray(user.customPermissions)
      ? sanitizePermissions(user.customPermissions)
      : null,
    effectivePermissions: resolveEffectivePermissions(
      { ...user, approvalStatus, workspaceMode },
      defaultUserPermissions
    ),
    isDevAccount: Boolean(user.isDevAccount),
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
    requestedAt: user.requestedAt || user.createdAt,
    approvedAt: user.approvedAt || null,
  };
}
