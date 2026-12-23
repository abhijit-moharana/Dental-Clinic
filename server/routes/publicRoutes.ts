import { Router } from 'express';
import { z } from 'zod';
import { db, type DbReview, type DbService } from '../db.js';
import { getAdminFirestore } from '../firebaseAdmin.js';
import { normalizeEmail, normalizePhone } from '../utils/normalize.js';

export const publicRouter = Router();

publicRouter.get('/services', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT id, name, duration_minutes AS durationMinutes, summary, icon, is_active AS isActive, sort_order AS sortOrder
       FROM services
       WHERE is_active = 1
       ORDER BY sort_order ASC, name ASC`
    )
    .all() as unknown as Array<{
    id: string;
    name: string;
    durationMinutes: number;
    summary: string;
    icon: string;
    isActive: number;
    sortOrder: number;
  }>;

  res.json({ services: rows });
});

publicRouter.get('/reviews', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT id, patient_name AS patientName, treatment, rating, quote, visit_label AS visitLabel, published
       FROM reviews
       WHERE published = 1
       ORDER BY created_at DESC`
    )
    .all() as unknown as Array<{
    id: string;
    patientName: string;
    treatment: string;
    rating: number;
    quote: string;
    visitLabel: string;
    published: number;
  }>;

  res.json({ reviews: rows });
});

const enquirySchema = z
  .object({
    name: z.string().trim().min(2, 'Please enter your name.').max(100),
    email: z
      .string()
      .trim()
      .email('Please enter a valid email address.')
      .optional()
      .or(z.literal('')),
    phone: z.string().trim().max(40).optional().or(z.literal('')),
    message: z
      .string()
      .trim()
      .min(5, 'Please share a brief message (at least 5 characters).')
      .max(1000),
  })
  .superRefine((data, ctx) => {
    const hasEmail = Boolean(data.email && data.email.trim().length > 0);
    const { normalized } = normalizePhone(data.phone);
    const hasPhone = Boolean(normalized && normalized.length >= 7);
    if (!hasEmail && !hasPhone) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Please provide an email address or phone number so we can reply.',
        path: ['phone'],
      });
    }
  });

publicRouter.post('/enquiries', async (req, res) => {
  const parsed = enquirySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid enquiry details.',
    });
    return;
  }

  const email = normalizeEmail(parsed.data.email);
  const { display: phoneDisplay } = normalizePhone(parsed.data.phone);

  const result = db
    .prepare(
      `INSERT INTO enquiries (name, email, phone, message, status)
       VALUES (?, ?, ?, ?, 'New')`
    )
    .run(parsed.data.name, email, phoneDisplay, parsed.data.message);

  const enquiryId = Number(result.lastInsertRowid);
  const created = db
    .prepare('SELECT * FROM enquiries WHERE id = ?')
    .get(enquiryId);

  // Mirror to Firestore if Admin SDK is configured
  const firestore = getAdminFirestore();
  if (firestore) {
    await firestore
      .collection('enquiries')
      .doc(`sqlite_${enquiryId}`)
      .set({
        sqliteId: enquiryId,
        name: parsed.data.name,
        email,
        phone: phoneDisplay,
        message: parsed.data.message,
        status: 'New',
        adminNote: '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })
      .catch(() => {});
  }

  res.status(201).json({ enquiry: created });
});

export type { DbService, DbReview };
