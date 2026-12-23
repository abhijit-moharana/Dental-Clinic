import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { clinicConfig } from '../../shared/clinicConfig.js';
import { hashPassword, requireAuth } from '../auth.js';
import {
  db,
  type DbAppointment,
  type DbEnquiry,
  type DbReview,
  type DbService,
  type DbUser,
} from '../db.js';
import {
  getAdminAuth,
  getAdminFirestore,
  isFirebaseAdminConfigured,
} from '../firebaseAdmin.js';
import {
  formatIsoDate,
  normalizeEmail,
  normalizePhone,
} from '../utils/normalize.js';

export const adminRouter = Router();

adminRouter.use(requireAuth('admin'));

interface AdminAppointmentRow extends DbAppointment {
  patient_name: string;
  patient_email: string | null;
  patient_phone: string | null;
}

const VALID_STATUSES = [
  'Pending',
  'Confirmed',
  'Rescheduled',
  'Completed',
  'Cancelled',
  'Rejected',
];

function getJoinedAppointment(id: number): AdminAppointmentRow | undefined {
  return db
    .prepare(
      `SELECT a.*, u.full_name AS patient_name, u.email AS patient_email, u.phone_display AS patient_phone
       FROM appointments a
       JOIN users u ON a.patient_id = u.id
       WHERE a.id = ?`
    )
    .get(id) as unknown as AdminAppointmentRow | undefined;
}

adminRouter.get('/overview', (_req, res) => {
  const todayStr = formatIsoDate(new Date());

  const apptStats = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN appointment_date = ? AND status IN ('Pending', 'Confirmed', 'Rescheduled') THEN 1 ELSE 0 END) AS today,
         SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) AS pending,
         SUM(CASE WHEN status = 'Confirmed' THEN 1 ELSE 0 END) AS confirmed,
         SUM(CASE WHEN status = 'Rescheduled' THEN 1 ELSE 0 END) AS rescheduled,
         SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed,
         SUM(CASE WHEN status IN ('Cancelled', 'Rejected') THEN 1 ELSE 0 END) AS cancelled
       FROM appointments`
    )
    .get(todayStr) as Record<string, number | null>;

  const servicesStats = db
    .prepare(
      `SELECT COUNT(*) AS total, SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active
       FROM services`
    )
    .get() as { total: number; active: number | null };

  const reviewsStats = db
    .prepare(
      `SELECT COUNT(*) AS total, SUM(CASE WHEN published = 1 THEN 1 ELSE 0 END) AS published
       FROM reviews`
    )
    .get() as { total: number; published: number | null };

  const enquiriesStats = db
    .prepare(
      `SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'New' THEN 1 ELSE 0 END) AS unread
       FROM enquiries`
    )
    .get() as { total: number; unread: number | null };

  const patientCount = (
    db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'patient'").get() as {
      count: number;
    }
  ).count;

  const recentAppointments = db
    .prepare(
      `SELECT a.id, a.service_name, a.appointment_date, a.appointment_time, a.status, a.updated_at, u.full_name AS patient_name
       FROM appointments a
       JOIN users u ON a.patient_id = u.id
       ORDER BY a.updated_at DESC
       LIMIT 6`
    )
    .all();

  const recentEnquiries = db
    .prepare(
      `SELECT id, name, phone, email, message, status, created_at
       FROM enquiries
       ORDER BY created_at DESC
       LIMIT 5`
    )
    .all();

  res.json({
    overview: {
      appointments: {
        total: apptStats.total || 0,
        today: apptStats.today || 0,
        pending: apptStats.pending || 0,
        confirmed: apptStats.confirmed || 0,
        rescheduled: apptStats.rescheduled || 0,
        completed: apptStats.completed || 0,
        cancelled: apptStats.cancelled || 0,
      },
      patients: patientCount,
      services: {
        total: servicesStats.total || 0,
        active: servicesStats.active || 0,
      },
      reviews: {
        total: reviewsStats.total || 0,
        published: reviewsStats.published || 0,
      },
      enquiries: {
        total: enquiriesStats.total || 0,
        unread: enquiriesStats.unread || 0,
      },
      firebaseAdminConfigured: isFirebaseAdminConfigured(),
      recentAppointments,
      recentEnquiries,
    },
  });
});

adminRouter.get('/appointments', (req, res) => {
  const statusFilter = String(req.query.status || '').trim();
  const dateFilter = String(req.query.date || '').trim();
  const search = String(req.query.search || '').trim().toLowerCase();
  const todayStr = formatIsoDate(new Date());

  const whereClauses: string[] = [];
  const params: Array<string | number> = [];

  if (statusFilter && VALID_STATUSES.includes(statusFilter)) {
    whereClauses.push('a.status = ?');
    params.push(statusFilter);
  }

  if (dateFilter === 'today') {
    whereClauses.push('a.appointment_date = ?');
    params.push(todayStr);
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(dateFilter)) {
    whereClauses.push('a.appointment_date = ?');
    params.push(dateFilter);
  }

  if (search) {
    whereClauses.push(
      `(LOWER(u.full_name) LIKE ? OR LOWER(COALESCE(u.email, '')) LIKE ? OR LOWER(COALESCE(u.phone_display, '')) LIKE ? OR LOWER(COALESCE(u.phone_normalized, '')) LIKE ? OR LOWER(a.service_name) LIKE ?)`
    );
    const pattern = `%${search}%`;
    params.push(pattern, pattern, pattern, pattern, pattern);
  }

  const whereSql =
    whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const rows = db
    .prepare(
      `SELECT a.*, u.full_name AS patient_name, u.email AS patient_email, u.phone_display AS patient_phone
       FROM appointments a
       JOIN users u ON a.patient_id = u.id
       ${whereSql}
       ORDER BY a.appointment_date ASC, a.appointment_time ASC`
    )
    .all(...params) as unknown as AdminAppointmentRow[];

  const summary = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN appointment_date = ? AND status IN ('Pending', 'Confirmed', 'Rescheduled') THEN 1 ELSE 0 END) AS today,
         SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) AS pending,
         SUM(CASE WHEN status = 'Confirmed' THEN 1 ELSE 0 END) AS confirmed,
         SUM(CASE WHEN status = 'Rescheduled' THEN 1 ELSE 0 END) AS rescheduled,
         SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed,
         SUM(CASE WHEN status IN ('Cancelled', 'Rejected') THEN 1 ELSE 0 END) AS cancelled
       FROM appointments`
    )
    .get(todayStr) as Record<string, number | null>;

  res.json({
    appointments: rows,
    summary: {
      total: summary.total || 0,
      today: summary.today || 0,
      pending: summary.pending || 0,
      confirmed: summary.confirmed || 0,
      rescheduled: summary.rescheduled || 0,
      completed: summary.completed || 0,
      cancelled: summary.cancelled || 0,
    },
    todayDate: todayStr,
  });
});

adminRouter.get('/patients', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const digits = q.replace(/\D/g, '');

  if (!q) {
    const recent = db
      .prepare(
        `SELECT id, full_name, email, phone_display
         FROM users
         WHERE role = 'patient'
         ORDER BY id DESC
         LIMIT 8`
      )
      .all() as Array<{
      id: number;
      full_name: string;
      email: string | null;
      phone_display: string | null;
    }>;
    res.json({ patients: recent });
    return;
  }

  const pattern = `%${q}%`;
  const digitPattern = digits ? `%${digits}%` : pattern;

  const matches = db
    .prepare(
      `SELECT id, full_name, email, phone_display
       FROM users
       WHERE role = 'patient'
         AND (
           LOWER(full_name) LIKE ?
           OR LOWER(COALESCE(email, '')) LIKE ?
           OR LOWER(COALESCE(phone_display, '')) LIKE ?
           OR COALESCE(phone_normalized, '') LIKE ?
         )
       ORDER BY full_name ASC
       LIMIT 10`
    )
    .all(pattern, pattern, pattern, digitPattern) as Array<{
    id: number;
    full_name: string;
    email: string | null;
    phone_display: string | null;
  }>;

  res.json({ patients: matches });
});

const adminCreateAppointmentSchema = z
  .object({
    patientId: z.number().int().positive().optional(),
    fullName: z.string().trim().max(100).optional(),
    phone: z.string().trim().max(40).optional(),
    email: z
      .string()
      .trim()
      .email('Please enter a valid email address.')
      .optional()
      .or(z.literal('')),
    serviceId: z.string().trim().min(1, 'Please choose a treatment.'),
    appointmentDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Please select a valid date.'),
    appointmentTime: z.string().trim().min(1, 'Please select a time slot.'),
    notes: z.string().trim().max(500).optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (!data.patientId) {
      if (!data.fullName || data.fullName.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Please enter the patient full name.',
          path: ['fullName'],
        });
      }
      const { normalized } = normalizePhone(data.phone);
      if (!normalized || normalized.length < 7) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Please enter a valid phone number (at least 7 digits).',
          path: ['phone'],
        });
      }
    }
  });

adminRouter.post('/appointments', async (req, res) => {
  const parsed = adminCreateAppointmentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid booking details.',
    });
    return;
  }

  const {
    patientId,
    fullName,
    phone,
    email,
    serviceId,
    appointmentDate,
    appointmentTime,
    notes,
  } = parsed.data;

  let serviceName = '';
  if (serviceId === 'general-consultation') {
    serviceName = 'General Consultation';
  } else {
    const dbService = db
      .prepare('SELECT id, name FROM services WHERE id = ?')
      .get(serviceId) as { id: string; name: string } | undefined;
    const configService = clinicConfig.servicesSection.items.find(
      (s) => s.id === serviceId
    );
    const matched = dbService || configService;
    if (!matched) {
      res.status(400).json({ error: 'Selected treatment is not recognized.' });
      return;
    }
    serviceName = matched.name;
  }

  const todayStr = formatIsoDate(new Date());
  if (appointmentDate < todayStr) {
    res.status(400).json({ error: 'Appointment date cannot be in the past.' });
    return;
  }

  const [y, m, d] = appointmentDate.split('-').map(Number);
  const dateObj = new Date(y, m - 1, d, 12, 0, 0, 0);
  if (
    Number.isNaN(dateObj.getTime()) ||
    dateObj.getFullYear() !== y ||
    dateObj.getMonth() !== m - 1 ||
    dateObj.getDate() !== d
  ) {
    res.status(400).json({ error: 'Invalid calendar date.' });
    return;
  }

  if (!clinicConfig.booking.openDaysOfWeek.includes(dateObj.getDay())) {
    res.status(400).json({ error: 'The clinic is closed on the selected date.' });
    return;
  }

  if (!clinicConfig.booking.timeSlots.includes(appointmentTime)) {
    res.status(400).json({ error: 'Selected time slot is not valid.' });
    return;
  }

  const conflict = db
    .prepare(
      `SELECT id FROM appointments
       WHERE appointment_date = ? AND appointment_time = ?
         AND status IN ('Pending', 'Confirmed', 'Rescheduled')`
    )
    .get(appointmentDate, appointmentTime);

  if (conflict) {
    res.status(409).json({
      error: 'This time slot was just reserved. Please pick another available slot.',
    });
    return;
  }

  let resolvedPatientId: number | null = null;
  let linkedExisting = false;

  if (patientId) {
    const existing = db
      .prepare("SELECT id FROM users WHERE id = ? AND role = 'patient'")
      .get(patientId) as { id: number } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Selected patient account was not found.' });
      return;
    }
    resolvedPatientId = existing.id;
    linkedExisting = true;
  } else {
    const cleanEmail = normalizeEmail(email);
    const { normalized: phoneNorm, display: phoneDisp } = normalizePhone(phone);

    if (phoneNorm) {
      const byPhone = db
        .prepare("SELECT * FROM users WHERE phone_normalized = ? AND role = 'patient'")
        .get(phoneNorm) as unknown as DbUser | undefined;
      if (byPhone) {
        resolvedPatientId = byPhone.id;
        linkedExisting = true;
      } else {
        const adminPhoneConflict = db
          .prepare('SELECT id FROM users WHERE phone_normalized = ?')
          .get(phoneNorm);
        if (adminPhoneConflict) {
          res.status(409).json({
            error: 'This phone number belongs to a staff account.',
          });
          return;
        }
      }
    }

    if (!resolvedPatientId && cleanEmail) {
      const byEmail = db
        .prepare("SELECT * FROM users WHERE LOWER(email) = ? AND role = 'patient'")
        .get(cleanEmail) as unknown as DbUser | undefined;
      if (byEmail) {
        resolvedPatientId = byEmail.id;
        linkedExisting = true;
      } else {
        const adminEmailConflict = db
          .prepare('SELECT id FROM users WHERE LOWER(email) = ?')
          .get(cleanEmail);
        if (adminEmailConflict) {
          res.status(409).json({
            error: 'This email belongs to a staff account.',
          });
          return;
        }
      }
    }

    if (!resolvedPatientId) {
      const placeholderHash = hashPassword(crypto.randomBytes(24).toString('hex'));
      const insertUser = db
        .prepare(
          `INSERT INTO users (role, full_name, email, phone_display, phone_normalized, password_hash)
           VALUES ('patient', ?, ?, ?, ?, ?)`
        )
        .run(
          fullName!.trim(),
          cleanEmail,
          phoneDisp,
          phoneNorm,
          placeholderHash
        );
      resolvedPatientId = Number(insertUser.lastInsertRowid);
    }
  }

  try {
    const insertAppt = db
      .prepare(
        `INSERT INTO appointments (
           patient_id, service_id, service_name, appointment_date, appointment_time,
           notes, status, booking_source
         ) VALUES (?, ?, ?, ?, ?, ?, 'Confirmed', 'clinic')`
      )
      .run(
        resolvedPatientId,
        serviceId,
        serviceName,
        appointmentDate,
        appointmentTime,
        notes
      );

    const created = getJoinedAppointment(Number(insertAppt.lastInsertRowid))!;

    const firestore = getAdminFirestore();
    if (firestore) {
      await firestore
        .collection('appointments')
        .doc(`sqlite_${created.id}`)
        .set({
          sqliteId: created.id,
          patientId: created.patient_id,
          patientName: created.patient_name,
          patientEmail: created.patient_email,
          patientPhone: created.patient_phone,
          serviceId: created.service_id,
          serviceName: created.service_name,
          appointmentDate: created.appointment_date,
          appointmentTime: created.appointment_time,
          notes: created.notes,
          status: created.status,
          bookingSource: 'clinic',
          previousDate: null,
          previousTime: null,
          adminNote: '',
          createdAtIso: new Date().toISOString(),
          updatedAtIso: new Date().toISOString(),
        })
        .catch(() => {});
    }

    res.status(201).json({
      appointment: created,
      linkedExisting,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : '';
    if (message.includes('UNIQUE')) {
      res.status(409).json({
        error: 'This time slot was just reserved. Please pick another available slot.',
      });
      return;
    }
    throw err;
  }
});

const noteBodySchema = z.object({
  adminNote: z.string().trim().max(400).optional(),
});

adminRouter.patch('/appointments/:id/accept', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid appointment ID.' });
    return;
  }
  const parsed = noteBodySchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid note input.' });
    return;
  }

  const appt = db
    .prepare('SELECT * FROM appointments WHERE id = ?')
    .get(id) as DbAppointment | undefined;
  if (!appt) {
    res.status(404).json({ error: 'Appointment not found.' });
    return;
  }

  const note = parsed.data.adminNote ?? appt.admin_note;
  db.prepare(
    `UPDATE appointments
     SET status = 'Confirmed', admin_note = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(note, id);

  res.json({ appointment: getJoinedAppointment(id) });
});

adminRouter.patch('/appointments/:id/reject', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid appointment ID.' });
    return;
  }
  const parsed = noteBodySchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid note input.' });
    return;
  }

  const appt = db
    .prepare('SELECT * FROM appointments WHERE id = ?')
    .get(id) as DbAppointment | undefined;
  if (!appt) {
    res.status(404).json({ error: 'Appointment not found.' });
    return;
  }
  if (appt.status === 'Completed') {
    res.status(400).json({ error: 'Completed appointments cannot be rejected.' });
    return;
  }

  const note = parsed.data.adminNote ?? appt.admin_note;
  db.prepare(
    `UPDATE appointments
     SET status = 'Rejected', admin_note = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(note, id);

  res.json({ appointment: getJoinedAppointment(id) });
});

adminRouter.patch('/appointments/:id/complete', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid appointment ID.' });
    return;
  }

  const parsed = noteBodySchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid note input.' });
    return;
  }

  const appt = db
    .prepare('SELECT * FROM appointments WHERE id = ?')
    .get(id) as DbAppointment | undefined;

  if (!appt) {
    res.status(404).json({ error: 'Appointment not found.' });
    return;
  }

  if (appt.status === 'Cancelled' || appt.status === 'Rejected') {
    res.status(400).json({
      error: `${appt.status} appointments cannot be marked completed.`,
    });
    return;
  }

  const note = parsed.data.adminNote ?? appt.admin_note;

  db.prepare(
    `UPDATE appointments
     SET status = 'Completed', admin_note = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(note, id);

  res.json({ appointment: getJoinedAppointment(id) });
});

adminRouter.patch('/appointments/:id/cancel', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid appointment ID.' });
    return;
  }

  const parsed = noteBodySchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid note input.' });
    return;
  }

  const appt = db
    .prepare('SELECT * FROM appointments WHERE id = ?')
    .get(id) as DbAppointment | undefined;

  if (!appt) {
    res.status(404).json({ error: 'Appointment not found.' });
    return;
  }

  if (appt.status === 'Completed') {
    res.status(400).json({ error: 'Completed appointments cannot be cancelled.' });
    return;
  }

  const note = parsed.data.adminNote ?? appt.admin_note;

  db.prepare(
    `UPDATE appointments
     SET status = 'Cancelled', admin_note = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(note, id);

  res.json({ appointment: getJoinedAppointment(id) });
});

const rescheduleSchema = z.object({
  newDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Please pick a valid date.'),
  newTime: z.string().trim().min(1, 'Please select a new time slot.'),
  adminNote: z.string().trim().max(400).optional(),
});

adminRouter.patch('/appointments/:id/reschedule', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid appointment ID.' });
    return;
  }

  const parsed = rescheduleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid reschedule details.',
    });
    return;
  }

  const { newDate, newTime, adminNote } = parsed.data;
  const todayStr = formatIsoDate(new Date());
  if (newDate < todayStr) {
    res.status(400).json({ error: 'New appointment date cannot be in the past.' });
    return;
  }

  const [y, m, d] = newDate.split('-').map(Number);
  const dateObj = new Date(y, m - 1, d, 12, 0, 0, 0);
  if (!clinicConfig.booking.openDaysOfWeek.includes(dateObj.getDay())) {
    res.status(400).json({ error: 'Clinic is closed on the selected date.' });
    return;
  }

  if (!clinicConfig.booking.timeSlots.includes(newTime)) {
    res.status(400).json({ error: 'Invalid clinic time slot.' });
    return;
  }

  const appt = db
    .prepare('SELECT * FROM appointments WHERE id = ?')
    .get(id) as DbAppointment | undefined;

  if (!appt) {
    res.status(404).json({ error: 'Appointment not found.' });
    return;
  }

  if (
    appt.status === 'Completed' ||
    appt.status === 'Cancelled' ||
    appt.status === 'Rejected'
  ) {
    res.status(400).json({
      error: `Cannot reschedule an appointment that is ${appt.status.toLowerCase()}.`,
    });
    return;
  }

  const conflict = db
    .prepare(
      `SELECT id FROM appointments
       WHERE appointment_date = ? AND appointment_time = ?
         AND status IN ('Pending', 'Confirmed', 'Rescheduled')
         AND id != ?`
    )
    .get(newDate, newTime, id);

  if (conflict) {
    res.status(409).json({
      error: 'Another active appointment already occupies that date and time.',
    });
    return;
  }

  const note = adminNote !== undefined ? adminNote : appt.admin_note;

  db.prepare(
    `UPDATE appointments
     SET previous_date = appointment_date,
         previous_time = appointment_time,
         appointment_date = ?,
         appointment_time = ?,
         status = 'Rescheduled',
         admin_note = ?,
         updated_at = datetime('now')
     WHERE id = ?`
  ).run(newDate, newTime, note, id);

  res.json({ appointment: getJoinedAppointment(id) });
});

// ---------------------------------------------------------------------------
// Dental Services Management
// ---------------------------------------------------------------------------
const serviceSchema = z.object({
  name: z.string().trim().min(2, 'Service name is required.').max(120),
  durationMinutes: z.number().int().min(10).max(240).default(45),
  summary: z.string().trim().min(5, 'Brief summary is required.').max(400),
  icon: z
    .enum([
      'shield',
      'sparkles',
      'scan',
      'smile',
      'heart',
      'align',
      'layers',
      'stethoscope',
      'zap',
    ])
    .default('shield'),
  isActive: z.boolean().optional().default(true),
});

function formatServiceRow(row: DbService) {
  return {
    id: row.id,
    name: row.name,
    durationMinutes: row.duration_minutes,
    summary: row.summary,
    icon: row.icon,
    isActive: row.is_active === 1,
    sortOrder: row.sort_order,
  };
}

adminRouter.get('/services', (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM services ORDER BY sort_order ASC, name ASC')
    .all() as unknown as DbService[];
  res.json({ services: rows.map(formatServiceRow) });
});

adminRouter.post('/services', async (req, res) => {
  const parsed = serviceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid service details.',
    });
    return;
  }

  const slugBase = parsed.data.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  const id = `${slugBase || 'service'}-${crypto.randomBytes(2).toString('hex')}`;
  const maxOrderRow = db
    .prepare('SELECT COALESCE(MAX(sort_order), 0) AS maxOrder FROM services')
    .get() as { maxOrder: number };

  db.prepare(
    `INSERT INTO services (id, name, duration_minutes, summary, icon, is_active, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    parsed.data.name,
    parsed.data.durationMinutes,
    parsed.data.summary,
    parsed.data.icon,
    parsed.data.isActive ? 1 : 0,
    (maxOrderRow.maxOrder || 0) + 1
  );

  const created = db
    .prepare('SELECT * FROM services WHERE id = ?')
    .get(id) as unknown as DbService;

  const firestore = getAdminFirestore();
  if (firestore) {
    await firestore
      .collection('services')
      .doc(id)
      .set(formatServiceRow(created))
      .catch(() => {});
  }

  res.status(201).json({ service: formatServiceRow(created) });
});

adminRouter.patch('/services/:id', async (req, res) => {
  const id = String(req.params.id || '').trim();
  const existing = db
    .prepare('SELECT * FROM services WHERE id = ?')
    .get(id) as unknown as DbService | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Service not found.' });
    return;
  }

  const parsed = serviceSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid service update.',
    });
    return;
  }

  db.prepare(
    `UPDATE services
     SET name = ?, duration_minutes = ?, summary = ?, icon = ?, is_active = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    parsed.data.name ?? existing.name,
    parsed.data.durationMinutes ?? existing.duration_minutes,
    parsed.data.summary ?? existing.summary,
    parsed.data.icon ?? existing.icon,
    parsed.data.isActive !== undefined
      ? parsed.data.isActive
        ? 1
        : 0
      : existing.is_active,
    id
  );

  const updated = db
    .prepare('SELECT * FROM services WHERE id = ?')
    .get(id) as unknown as DbService;

  const firestore = getAdminFirestore();
  if (firestore) {
    await firestore
      .collection('services')
      .doc(id)
      .set(formatServiceRow(updated), { merge: true })
      .catch(() => {});
  }

  res.json({ service: formatServiceRow(updated) });
});

adminRouter.delete('/services/:id', async (req, res) => {
  const id = String(req.params.id || '').trim();
  const info = db.prepare('DELETE FROM services WHERE id = ?').run(id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Service not found.' });
    return;
  }

  const firestore = getAdminFirestore();
  if (firestore) {
    await firestore.collection('services').doc(id).delete().catch(() => {});
  }

  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Patient Reviews Management
// ---------------------------------------------------------------------------
const reviewSchema = z.object({
  patientName: z.string().trim().min(2, 'Patient name is required.').max(100),
  treatment: z.string().trim().min(2, 'Treatment label is required.').max(100),
  rating: z.number().int().min(1).max(5).default(5),
  quote: z.string().trim().min(8, 'Review quote is required.').max(600),
  visitLabel: z.string().trim().min(2).max(40).default('Verified visit'),
  published: z.boolean().optional().default(true),
});

function formatReviewRow(row: DbReview) {
  return {
    id: row.id,
    patientName: row.patient_name,
    treatment: row.treatment,
    rating: row.rating,
    quote: row.quote,
    visitLabel: row.visit_label,
    published: row.published === 1,
    createdAt: row.created_at,
  };
}

adminRouter.get('/reviews', (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM reviews ORDER BY created_at DESC')
    .all() as unknown as DbReview[];
  res.json({ reviews: rows.map(formatReviewRow) });
});

adminRouter.post('/reviews', async (req, res) => {
  const parsed = reviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid review details.',
    });
    return;
  }

  const id = `rev-${crypto.randomBytes(4).toString('hex')}`;
  db.prepare(
    `INSERT INTO reviews (id, patient_name, treatment, rating, quote, visit_label, published)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    parsed.data.patientName,
    parsed.data.treatment,
    parsed.data.rating,
    parsed.data.quote,
    parsed.data.visitLabel,
    parsed.data.published ? 1 : 0
  );

  const created = db
    .prepare('SELECT * FROM reviews WHERE id = ?')
    .get(id) as unknown as DbReview;

  const firestore = getAdminFirestore();
  if (firestore) {
    await firestore
      .collection('reviews')
      .doc(id)
      .set(formatReviewRow(created))
      .catch(() => {});
  }

  res.status(201).json({ review: formatReviewRow(created) });
});

adminRouter.patch('/reviews/:id', async (req, res) => {
  const id = String(req.params.id || '').trim();
  const existing = db
    .prepare('SELECT * FROM reviews WHERE id = ?')
    .get(id) as unknown as DbReview | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Review not found.' });
    return;
  }

  const parsed = reviewSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid review update.',
    });
    return;
  }

  db.prepare(
    `UPDATE reviews
     SET patient_name = ?, treatment = ?, rating = ?, quote = ?, visit_label = ?, published = ?
     WHERE id = ?`
  ).run(
    parsed.data.patientName ?? existing.patient_name,
    parsed.data.treatment ?? existing.treatment,
    parsed.data.rating ?? existing.rating,
    parsed.data.quote ?? existing.quote,
    parsed.data.visitLabel ?? existing.visit_label,
    parsed.data.published !== undefined
      ? parsed.data.published
        ? 1
        : 0
      : existing.published,
    id
  );

  const updated = db
    .prepare('SELECT * FROM reviews WHERE id = ?')
    .get(id) as unknown as DbReview;

  const firestore = getAdminFirestore();
  if (firestore) {
    await firestore
      .collection('reviews')
      .doc(id)
      .set(formatReviewRow(updated), { merge: true })
      .catch(() => {});
  }

  res.json({ review: formatReviewRow(updated) });
});

adminRouter.delete('/reviews/:id', async (req, res) => {
  const id = String(req.params.id || '').trim();
  const info = db.prepare('DELETE FROM reviews WHERE id = ?').run(id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Review not found.' });
    return;
  }

  const firestore = getAdminFirestore();
  if (firestore) {
    await firestore.collection('reviews').doc(id).delete().catch(() => {});
  }

  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Website Enquiries Management
// ---------------------------------------------------------------------------
adminRouter.get('/enquiries', (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM enquiries ORDER BY created_at DESC')
    .all() as unknown as DbEnquiry[];
  res.json({ enquiries: rows });
});

const enquiryUpdateSchema = z.object({
  status: z.enum(['New', 'Contacted', 'Resolved']).optional(),
  adminNote: z.string().trim().max(500).optional(),
});

adminRouter.patch('/enquiries/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid enquiry ID.' });
    return;
  }

  const existing = db
    .prepare('SELECT * FROM enquiries WHERE id = ?')
    .get(id) as unknown as DbEnquiry | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Enquiry not found.' });
    return;
  }

  const parsed = enquiryUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid enquiry update.' });
    return;
  }

  const nextStatus = parsed.data.status ?? existing.status;
  const nextNote = parsed.data.adminNote ?? existing.admin_note;

  db.prepare(
    `UPDATE enquiries
     SET status = ?, admin_note = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(nextStatus, nextNote, id);

  const updated = db
    .prepare('SELECT * FROM enquiries WHERE id = ?')
    .get(id) as unknown as DbEnquiry;

  const firestore = getAdminFirestore();
  if (firestore) {
    await firestore
      .collection('enquiries')
      .doc(`sqlite_${id}`)
      .set(
        {
          status: nextStatus,
          adminNote: nextNote,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      )
      .catch(() => {});
  }

  res.json({ enquiry: updated });
});

adminRouter.delete('/enquiries/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid enquiry ID.' });
    return;
  }
  const info = db.prepare('DELETE FROM enquiries WHERE id = ?').run(id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Enquiry not found.' });
    return;
  }

  const firestore = getAdminFirestore();
  if (firestore) {
    await firestore
      .collection('enquiries')
      .doc(`sqlite_${id}`)
      .delete()
      .catch(() => {});
  }

  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Firebase Admin Custom Claim Role Management
// ---------------------------------------------------------------------------
const setRoleSchema = z.object({
  email: z.string().trim().email('Valid email address required.'),
  makeAdmin: z.boolean(),
});

adminRouter.post('/set-role', async (req, res) => {
  const parsed = setRoleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid role assignment payload.',
    });
    return;
  }

  const adminAuth = getAdminAuth();
  if (!adminAuth) {
    res.status(503).json({
      error:
        'Firebase Admin SDK is not configured. Configure service account credentials first.',
    });
    return;
  }

  try {
    const targetEmail = parsed.data.email.toLowerCase();
    const userRecord = await adminAuth.getUserByEmail(targetEmail);
    const claims = parsed.data.makeAdmin
      ? { admin: true, role: 'admin' }
      : { admin: false, role: 'patient' };
    await adminAuth.setCustomUserClaims(userRecord.uid, claims);

    const firestore = getAdminFirestore();
    if (firestore) {
      await firestore
        .collection('users')
        .doc(userRecord.uid)
        .set(
          {
            uid: userRecord.uid,
            email: targetEmail,
            role: parsed.data.makeAdmin ? 'admin' : 'patient',
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        )
        .catch(() => {});
    }

    res.json({
      ok: true,
      uid: userRecord.uid,
      email: targetEmail,
      claims,
    });
  } catch (err) {
    res.status(404).json({
      error:
        err instanceof Error
          ? err.message
          : 'Could not find Firebase user for that email.',
    });
  }
});
