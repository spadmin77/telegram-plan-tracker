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
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

function createEmptyDb() {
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
    : 'approved'; // existing pre-migration users stay approved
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

export function loadDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_PATH)) {
    const fresh = createEmptyDb();
    saveDb(fresh);
    return fresh;
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw);

    const workspaces =
      parsed.workspaces && typeof parsed.workspaces === 'object' ? { ...parsed.workspaces } : {};
    if (!workspaces[SHARED_WORKSPACE_ID] || !Array.isArray(workspaces[SHARED_WORKSPACE_ID].activities)) {
      // Migrate legacy single `plan` into shared Beriyaansii workspace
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
  } catch {
    const fresh = createEmptyDb();
    saveDb(fresh);
    return fresh;
  }
}

export function saveDb(db) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpPath = `${DB_PATH}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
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
