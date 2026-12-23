import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import {
  clearSessionCookie,
  hashPassword,
  setSessionCookie,
  verifyPassword,
  type AuthenticatedRequest,
} from '../auth.js';
import { db, type DbUser } from '../db.js';
import {
  getAdminFirestore,
  getFirebaseAdminInitError,
  hasAdminClaim,
  isFirebaseAdminConfigured,
  verifyIdTokenWithAdmin,
} from '../firebaseAdmin.js';
import { normalizeEmail, normalizePhone } from '../utils/normalize.js';

export const authRouter = Router();

function sanitizeUser(user: DbUser) {
  return {
    id: user.id,
    uid: user.firebase_uid || undefined,
    role: user.role,
    fullName: user.full_name,
    email: user.email,
    phone: user.phone_display,
  };
}

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Please enter your full name.').max(100),
    email: z
      .string()
      .trim()
      .email('Please enter a valid email address.')
      .optional()
      .or(z.literal('')),
    phone: z.string().trim().optional().or(z.literal('')),
    password: z.string().min(6, 'Password must be at least 6 characters.').max(128),
  })
  .superRefine((data, ctx) => {
    const hasEmail = Boolean(data.email && data.email.trim().length > 0);
    const { normalized } = normalizePhone(data.phone);
    const hasPhone = Boolean(normalized && normalized.length >= 7);

    if (!hasEmail && !hasPhone) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Please provide either an email address or a phone number.',
        path: ['email'],
      });
    }
    if (
      data.phone &&
      data.phone.trim().length > 0 &&
      (!normalized || normalized.length < 7)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Please enter a valid phone number (at least 7 digits).',
        path: ['phone'],
      });
    }
  });

authRouter.post('/patient/register', (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid registration details.',
    });
    return;
  }

  const email = normalizeEmail(parsed.data.email);
  const { normalized: phoneNormalized, display: phoneDisplay } = normalizePhone(
    parsed.data.phone
  );

  if (email) {
    const existingEmail = db
      .prepare('SELECT id FROM users WHERE LOWER(email) = ?')
      .get(email);
    if (existingEmail) {
      res.status(409).json({
        error: 'An account with this email already exists. Please sign in instead.',
      });
      return;
    }
  }

  if (phoneNormalized) {
    const existingPhone = db
      .prepare('SELECT id FROM users WHERE phone_normalized = ?')
      .get(phoneNormalized);
    if (existingPhone) {
      res.status(409).json({
        error: 'An account with this phone number already exists. Please sign in instead.',
      });
      return;
    }
  }

  const passwordHash = hashPassword(parsed.data.password);
  const result = db
    .prepare(
      `INSERT INTO users (role, full_name, email, phone_display, phone_normalized, password_hash)
       VALUES ('patient', ?, ?, ?, ?, ?)`
    )
    .run(
      parsed.data.fullName,
      email,
      phoneDisplay,
      phoneNormalized,
      passwordHash
    );

  const user = db
    .prepare('SELECT * FROM users WHERE id = ?')
    .get(Number(result.lastInsertRowid)) as unknown as DbUser;

  setSessionCookie(res, user.id, user.role);
  res.status(201).json({ user: sanitizeUser(user) });
});

const patientLoginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(3, 'Enter your email address or phone number.'),
  password: z.string().min(1, 'Enter your password.'),
});

authRouter.post('/patient/login', (req, res) => {
  const parsed = patientLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid login details.',
    });
    return;
  }

  const { identifier, password } = parsed.data;
  let user: DbUser | undefined;

  if (identifier.includes('@')) {
    const email = normalizeEmail(identifier);
    user = db
      .prepare('SELECT * FROM users WHERE LOWER(email) = ?')
      .get(email) as DbUser | undefined;
  } else {
    const { normalized } = normalizePhone(identifier);
    if (normalized) {
      user = db
        .prepare('SELECT * FROM users WHERE phone_normalized = ?')
        .get(normalized) as DbUser | undefined;
    }
  }

  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({
      error: 'Invalid email/phone or password. Please check and try again.',
    });
    return;
  }

  if (user.role !== 'patient') {
    res.status(403).json({
      error:
        'This is an Administrator account. Please sign in through the Dentist Admin portal.',
    });
    return;
  }

  setSessionCookie(res, user.id, user.role, user.firebase_uid || undefined);
  res.json({ user: sanitizeUser(user) });
});

const firebaseTokenSchema = z.object({
  idToken: z.string().trim().min(10, 'Firebase ID token is required.'),
  fullName: z.string().trim().max(100).optional(),
  phone: z.string().trim().max(40).optional(),
});

/**
 * Verifies a Firebase ID token (Google Sign-In or Firebase Email/Phone Auth)
 * on the backend using Firebase Admin SDK, upserts the patient profile in
 * SQLite + Firestore, and issues a secure HttpOnly backend session cookie.
 */
authRouter.post('/patient/firebase-session', async (req, res) => {
  const parsed = firebaseTokenSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid Firebase authentication payload.' });
    return;
  }

  if (!isFirebaseAdminConfigured()) {
    res.status(503).json({
      error:
        getFirebaseAdminInitError() ||
        'Firebase Admin SDK is not configured on the server.',
      code: 'ADMIN_SDK_UNCONFIGURED',
    });
    return;
  }

  try {
    const decoded = await verifyIdTokenWithAdmin(parsed.data.idToken);
    if (!decoded) {
      res.status(401).json({ error: 'Could not verify Firebase ID token.' });
      return;
    }

    if (hasAdminClaim(decoded)) {
      res.status(403).json({
        error:
          'This account has Administrator privileges. Please sign in through the Dentist / Admin portal.',
      });
      return;
    }

    const email = normalizeEmail(decoded.email);
    const { normalized: phoneNorm, display: phoneDisp } = normalizePhone(
      parsed.data.phone || decoded.phone_number
    );
    const displayName =
      parsed.data.fullName?.trim() ||
      (typeof decoded.name === 'string' && decoded.name.trim()) ||
      email ||
      'Patient';

    let user = db
      .prepare('SELECT * FROM users WHERE firebase_uid = ?')
      .get(decoded.uid) as unknown as DbUser | undefined;

    if (!user && email) {
      user = db
        .prepare('SELECT * FROM users WHERE LOWER(email) = ?')
        .get(email) as unknown as DbUser | undefined;
    }

    if (user && user.role === 'admin') {
      res.status(403).json({
        error:
          'This email is registered as an Administrator account. Please sign in through the Dentist / Admin portal.',
      });
      return;
    }

    if (user) {
      db.prepare(
        `UPDATE users
         SET firebase_uid = COALESCE(firebase_uid, ?),
             full_name = CASE WHEN ? != '' THEN ? ELSE full_name END,
             email = COALESCE(email, ?),
             phone_display = COALESCE(phone_display, ?),
             phone_normalized = COALESCE(phone_normalized, ?)
         WHERE id = ?`
      ).run(
        decoded.uid,
        displayName,
        displayName,
        email,
        phoneDisp,
        phoneNorm,
        user.id
      );
      user = db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(user.id) as unknown as DbUser;
    } else {
      const placeholderPass = hashPassword(crypto.randomBytes(24).toString('hex'));
      const insert = db
        .prepare(
          `INSERT INTO users (firebase_uid, role, full_name, email, phone_display, phone_normalized, password_hash)
           VALUES (?, 'patient', ?, ?, ?, ?, ?)`
        )
        .run(
          decoded.uid,
          displayName,
          email,
          phoneDisp,
          phoneNorm,
          placeholderPass
        );
      user = db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(Number(insert.lastInsertRowid)) as unknown as DbUser;
    }

    // Mirror/upsert cleanly in Cloud Firestore via Admin SDK
    const firestore = getAdminFirestore();
    if (firestore) {
      await firestore
        .collection('users')
        .doc(decoded.uid)
        .set(
          {
            uid: decoded.uid,
            role: 'patient',
            fullName: user.full_name,
            email: user.email,
            phone: user.phone_display,
            phoneNormalized: user.phone_normalized,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        )
        .catch(() => {});
    }

    setSessionCookie(res, user.id, 'patient', decoded.uid);
    res.json({ user: sanitizeUser(user) });
  } catch (err) {
    console.error('Firebase patient session error:', err);
    res.status(401).json({ error: 'Invalid or expired Firebase sign-in session.' });
  }
});

/**
 * Admin Firebase Authentication endpoint.
 * Strictly verifies the Firebase ID token AND requires Firebase Custom Claims
 * ({ admin: true } or { role: 'admin' }) via Firebase Admin SDK.
 */
authRouter.post('/admin/firebase-login', async (req, res) => {
  const parsed = firebaseTokenSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Firebase ID token is required.' });
    return;
  }

  if (!isFirebaseAdminConfigured()) {
    res.status(503).json({
      error:
        getFirebaseAdminInitError() ||
        'Firebase Admin SDK is not configured on the server yet.',
      code: 'ADMIN_SDK_UNCONFIGURED',
    });
    return;
  }

  try {
    const decoded = await verifyIdTokenWithAdmin(parsed.data.idToken);
    if (!decoded) {
      res.status(401).json({ error: 'Unable to verify Firebase ID token.' });
      return;
    }

    if (!hasAdminClaim(decoded)) {
      res.status(403).json({
        error:
          'Access denied. This account does not have Administrator privileges (missing Firebase admin custom claim).',
      });
      return;
    }

    const email = normalizeEmail(decoded.email);
    const fullName =
      (typeof decoded.name === 'string' && decoded.name.trim()) ||
      email ||
      'Clinic Administrator';

    let adminUser = db
      .prepare('SELECT * FROM users WHERE firebase_uid = ?')
      .get(decoded.uid) as unknown as DbUser | undefined;

    if (!adminUser && email) {
      adminUser = db
        .prepare('SELECT * FROM users WHERE LOWER(email) = ?')
        .get(email) as unknown as DbUser | undefined;
    }

    if (adminUser) {
      db.prepare(
        `UPDATE users
         SET firebase_uid = ?, role = 'admin', full_name = ?
         WHERE id = ?`
      ).run(decoded.uid, fullName, adminUser.id);
      adminUser = db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(adminUser.id) as unknown as DbUser;
    } else {
      const placeholderPass = hashPassword(crypto.randomBytes(24).toString('hex'));
      const insert = db
        .prepare(
          `INSERT INTO users (firebase_uid, role, full_name, email, password_hash)
           VALUES (?, 'admin', ?, ?, ?)`
        )
        .run(decoded.uid, fullName, email, placeholderPass);
      adminUser = db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(Number(insert.lastInsertRowid)) as unknown as DbUser;
    }

    setSessionCookie(res, adminUser.id, 'admin', decoded.uid);
    res.json({ user: sanitizeUser(adminUser) });
  } catch (err) {
    console.error('Admin Firebase verification error:', err);
    res.status(401).json({ error: 'Invalid or expired Firebase admin credentials.' });
  }
});

authRouter.get('/admin/status', (_req, res) => {
  res.json({
    firebaseAdminConfigured: isFirebaseAdminConfigured(),
    initError: isFirebaseAdminConfigured() ? null : getFirebaseAdminInitError(),
  });
});

authRouter.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

authRouter.get('/me', (req: AuthenticatedRequest, res) => {
  if (!req.user) {
    res.json({ user: null });
    return;
  }

  if (req.user.id > 0) {
    const user = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(req.user.id) as unknown as DbUser | undefined;

    if (user) {
      res.json({ user: sanitizeUser(user) });
      return;
    }
  }

  if (req.user.firebaseUid) {
    const fbUser = db
      .prepare('SELECT * FROM users WHERE firebase_uid = ?')
      .get(req.user.firebaseUid) as unknown as DbUser | undefined;
    if (fbUser) {
      res.json({ user: sanitizeUser(fbUser) });
      return;
    }
  }

  clearSessionCookie(res);
  res.json({ user: null });
});
