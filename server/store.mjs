import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from 'redis';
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

// Cache TCP Redis client across warm serverless invocations
const tcpClientCache = new Map();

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

  // Support custom-prefixed Vercel Marketplace Upstash REST integrations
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

  async function load() {
    if (mode === 'redis') {
      const raw = await redisRestCommand(['GET', REDIS_DB_KEY]);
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

    if (mode === 'redis-tcp') {
      const client = await getConnectedTcpClient(tcpRedisUrl);
      const raw = await client.get(REDIS_DB_KEY);
      if (!raw) {
        const fresh = createEmptyDb();
        await save(fresh);
        return fresh;
      }
      try {
        return normalizeDb(JSON.parse(raw));
      } catch {
        const fresh = createEmptyDb();
        await save(fresh);
        return fresh;
      }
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
