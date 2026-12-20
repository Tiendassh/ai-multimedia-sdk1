import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { config } from '../config.ts';

interface StoredCredential {
  salt: string;
  hash: string;
}

interface SessionRecord {
  tokenHash: string;
  userId: string;
  role: 'admin' | 'tester';
  createdAt: number;
  expiresAt: number;
}

const sessions = new Map<string, SessionRecord>();
let claimedCredential: StoredCredential | null = null;

function hashPassword(password: string, salt?: string): StoredCredential {
  const usedSalt = salt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { salt: usedSalt, hash: derived };
}

function verifyPassword(password: string, stored: StoredCredential): boolean {
  const candidate = crypto.scryptSync(password, stored.salt, 64);
  const expected = Buffer.from(stored.hash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function getEnvCredential(): StoredCredential | null {
  const envPass = config.CONSOLE_ADMIN_PASSWORD.trim();
  if (!envPass) return null;
  return hashPassword(envPass, 'env-configured-console-salt-v1');
}

export function getAuthStatus() {
  const envConfigured = config.CONSOLE_ADMIN_PASSWORD.trim().length > 0;
  const claimed = claimedCredential !== null;
  return {
    envConfigured,
    claimed,
    needsFirstRunSetup: !envConfigured && !claimed,
    authRequired: true,
    activeSessions: countActiveSessions(),
  };
}

function countActiveSessions(): number {
  const now = Date.now();
  let count = 0;
  for (const [key, session] of sessions.entries()) {
    if (session.expiresAt <= now) {
      sessions.delete(key);
    } else {
      count += 1;
    }
  }
  return count;
}

function issueSession(userId: string, role: 'admin' | 'tester') {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(token);
  const now = Date.now();
  const expiresAt = now + config.SESSION_TTL_MINUTES * 60_000;

  sessions.set(tokenHash, { tokenHash, userId, role, createdAt: now, expiresAt });
  return {
    token,
    userId,
    role,
    expiresAt: new Date(expiresAt).toISOString(),
  };
}

export function claimFirstRunAdmin(password: string) {
  if (config.CONSOLE_ADMIN_PASSWORD.trim().length > 0) {
    return {
      ok: false as const,
      status: 409,
      error: 'La contraseña de consola ya está definida por variable de entorno.',
    };
  }
  if (claimedCredential !== null) {
    return {
      ok: false as const,
      status: 409,
      error: 'El acceso inicial ya fue configurado en este servidor.',
    };
  }
  claimedCredential = hashPassword(password);
  const session = issueSession('admin-local', 'admin');
  return { ok: true as const, session };
}

export function authenticatePassword(password: string) {
  const envCred = getEnvCredential();
  if (envCred) {
    if (!verifyPassword(password, envCred)) {
      return { ok: false as const, status: 401, error: 'Contraseña incorrecta.' };
    }
    return { ok: true as const, session: issueSession('admin-env', 'admin') };
  }

  if (!claimedCredential) {
    return {
      ok: false as const,
      status: 403,
      error: 'Configurá primero la contraseña inicial de la consola.',
    };
  }

  if (!verifyPassword(password, claimedCredential)) {
    return { ok: false as const, status: 401, error: 'Contraseña incorrecta.' };
  }

  return { ok: true as const, session: issueSession('admin-local', 'admin') };
}

export function revokeSessionByToken(token: string): void {
  sessions.delete(hashToken(token));
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

export function validateSessionToken(token: string | null): SessionRecord | null {
  if (!token) return null;
  const record = sessions.get(hashToken(token));
  if (!record) return null;
  if (record.expiresAt <= Date.now()) {
    sessions.delete(record.tokenHash);
    return null;
  }
  return record;
}

export interface AuthenticatedRequest extends Request {
  authSession?: SessionRecord;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  const session = validateSessionToken(token);
  if (!session) {
    res.status(401).json({
      error: 'Sesión no válida o expirada. Iniciá sesión en la consola de pruebas.',
    });
    return;
  }
  req.authSession = session;
  next();
}
