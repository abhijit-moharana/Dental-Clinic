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
import { normalizeEmail, normalizePhone } from '../utils/normalize.js';

export const authRouter = Router();

function sanitizeUser(user: DbUser) {
  return {
    id: user.id,
    role: user.role,
    fullName: user.full_name,
    email: user.email,
    phone: user.phone_display,
  };
}

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Please enter your full name.').max(100),
    email: z.string().trim().email('Please enter a valid email address.').optional().or(z.literal('')),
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
    if (data.phone && data.phone.trim().length > 0 && (!normalized || normalized.length < 7)) {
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
        'This is a Dentist / Admin account. Please sign in through the Dentist Admin portal.',
    });
    return;
  }

  setSessionCookie(res, user.id, user.role);
  res.json({ user: sanitizeUser(user) });
});

const adminLoginSchema = z.object({
  email: z.string().trim().email('Enter a valid dentist admin email.'),
  password: z.string().min(1, 'Enter your password.'),
});

authRouter.post('/admin/login', (req, res) => {
  const parsed = adminLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid credentials.',
    });
    return;
  }

  const email = normalizeEmail(parsed.data.email);
  const user = db
    .prepare('SELECT * FROM users WHERE LOWER(email) = ?')
    .get(email) as DbUser | undefined;

  if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid admin email or password.' });
    return;
  }

  if (user.role !== 'admin') {
    res.status(403).json({
      error: 'Access denied. Only authorized Dentist / Admin accounts can sign in here.',
    });
    return;
  }

  setSessionCookie(res, user.id, user.role);
  res.json({ user: sanitizeUser(user) });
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
  const user = db
    .prepare('SELECT * FROM users WHERE id = ?')
    .get(req.user.id) as DbUser | undefined;

  if (!user) {
    clearSessionCookie(res);
    res.json({ user: null });
    return;
  }

  res.json({ user: sanitizeUser(user) });
});
