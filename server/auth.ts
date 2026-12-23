import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import { hasAdminClaim, verifyIdTokenWithAdmin } from './firebaseAdmin.js';
import { db, type DbUser } from './db.js';

export type UserRole = 'patient' | 'admin';

export interface SessionPayload {
  userId: number;
  role: UserRole;
  firebaseUid?: string;
  exp: number;
}

export interface AuthenticatedRequest extends Request {
  user?: {
    id: number;
    role: UserRole;
    firebaseUid?: string;
  };
}

export const SESSION_COOKIE_NAME = 'lumina_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

function getSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  const dataDir = path.resolve(process.cwd(), 'server', 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  const secretPath = path.join(dataDir, '.session-secret');
  if (fs.existsSync(secretPath)) {
    return fs.readFileSync(secretPath, 'utf8').trim();
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(secretPath, generated, { encoding: 'utf8', mode: 0o600 });
  return generated;
}

const SESSION_SECRET = getSessionSecret();

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuffer = Buffer.from(keyHex, 'hex');
  const derivedBuffer = crypto.scryptSync(password, salt, 64);
  if (keyBuffer.length !== derivedBuffer.length) return false;
  return crypto.timingSafeEqual(keyBuffer, derivedBuffer);
}

export function signSessionToken(payload: Omit<SessionPayload, 'exp'>): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig);
  const expectedBuf = Buffer.from(expectedSig);
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (!parsed.userId || !parsed.role || !parsed.exp) return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function setSessionCookie(
  res: Response,
  userId: number,
  role: UserRole,
  firebaseUid?: string
): void {
  const token = signSessionToken({ userId, role, firebaseUid });
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: SESSION_TTL_MS,
    path: '/',
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  });
}

export async function attachAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  // 1. Check signed HttpOnly cookie first
  const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = verifySessionToken(token);
  if (session) {
    req.user = {
      id: session.userId,
      role: session.role,
      firebaseUid: session.firebaseUid,
    };
    next();
    return;
  }

  // 2. Also support Authorization: Bearer <firebaseIdToken> verified by Firebase Admin SDK
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const idToken = authHeader.slice(7).trim();
    try {
      const decoded = await verifyIdTokenWithAdmin(idToken);
      if (decoded) {
        const role: UserRole = hasAdminClaim(decoded) ? 'admin' : 'patient';
        const localUser = db
          .prepare('SELECT id FROM users WHERE firebase_uid = ?')
          .get(decoded.uid) as unknown as Pick<DbUser, 'id'> | undefined;
        req.user = {
          id: localUser?.id ?? 0,
          role,
          firebaseUid: decoded.uid,
        };
      }
    } catch {
      // Invalid or expired Firebase token; treat as unauthenticated
    }
  }

  next();
}

export function requireAuth(role?: UserRole) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (role && req.user.role !== role) {
      res.status(403).json({
        error:
          role === 'admin'
            ? 'Restricted to authorized Administrator accounts.'
            : 'Restricted to Patient accounts.',
      });
      return;
    }
    next();
  };
}
