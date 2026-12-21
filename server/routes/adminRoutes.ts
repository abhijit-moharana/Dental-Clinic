import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { clinicConfig } from '../../shared/clinicConfig.js';
import { hashPassword, requireAuth } from '../auth.js';
import { db, type DbAppointment, type DbUser } from '../db.js';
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

adminRouter.get('/appointments', (req, res) => {
  const statusFilter = String(req.query.status || '').trim();
  const dateFilter = String(req.query.date || '').trim();
  const search = String(req.query.search || '').trim().toLowerCase();
  const todayStr = formatIsoDate(new Date());

  const whereClauses: string[] = [];
  const params: Array<string | number> = [];

  if (
    statusFilter &&
    ['Confirmed', 'Rescheduled', 'Completed', 'Cancelled'].includes(statusFilter)
  ) {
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
         SUM(CASE WHEN appointment_date = ? AND status IN ('Confirmed', 'Rescheduled') THEN 1 ELSE 0 END) AS today,
         SUM(CASE WHEN status = 'Confirmed' THEN 1 ELSE 0 END) AS confirmed,
         SUM(CASE WHEN status = 'Rescheduled' THEN 1 ELSE 0 END) AS rescheduled,
         SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed,
         SUM(CASE WHEN status = 'Cancelled' THEN 1 ELSE 0 END) AS cancelled
       FROM appointments`
    )
    .get(todayStr) as {
    total: number;
    today: number | null;
    confirmed: number | null;
    rescheduled: number | null;
    completed: number | null;
    cancelled: number | null;
  };

  res.json({
    appointments: rows,
    summary: {
      total: summary.total || 0,
      today: summary.today || 0,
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

adminRouter.post('/appointments', (req, res) => {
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

  // Validate service (General Consultation quick default OR configured clinic service)
  let serviceName = '';
  if (serviceId === 'general-consultation') {
    serviceName = 'General Consultation';
  } else {
    const matchedService = clinicConfig.servicesSection.items.find(
      (s) => s.id === serviceId
    );
    if (!matchedService) {
      res.status(400).json({ error: 'Selected treatment is not recognized.' });
      return;
    }
    serviceName = matchedService.name;
  }

  // Validate date & clinic open day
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
    res.status(400).json({ error: 'The clinic is closed on Sundays.' });
    return;
  }

  if (!clinicConfig.booking.timeSlots.includes(appointmentTime)) {
    res.status(400).json({ error: 'Selected time slot is not valid.' });
    return;
  }

  // Check active slot availability before creating patient record
  const conflict = db
    .prepare(
      `SELECT id FROM appointments
       WHERE appointment_date = ? AND appointment_time = ?
         AND status IN ('Confirmed', 'Rescheduled')`
    )
    .get(appointmentDate, appointmentTime);

  if (conflict) {
    res.status(409).json({
      error: 'This time slot was just reserved. Please pick another available slot.',
    });
    return;
  }

  // Resolve or create patient record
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
      // Create walk-in patient record with random unguessable password hash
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

    const created = db
      .prepare(
        `SELECT a.*, u.full_name AS patient_name, u.email AS patient_email, u.phone_display AS patient_phone
         FROM appointments a
         JOIN users u ON a.patient_id = u.id
         WHERE a.id = ?`
      )
      .get(Number(insertAppt.lastInsertRowid)) as unknown as AdminAppointmentRow;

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

  if (appt.status === 'Cancelled') {
    res.status(400).json({ error: 'Cancelled appointments cannot be marked completed.' });
    return;
  }

  const note = parsed.data.adminNote ?? appt.admin_note;

  db.prepare(
    `UPDATE appointments
     SET status = 'Completed', admin_note = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(note, id);

  const updated = db
    .prepare(
      `SELECT a.*, u.full_name AS patient_name, u.email AS patient_email, u.phone_display AS patient_phone
       FROM appointments a JOIN users u ON a.patient_id = u.id
       WHERE a.id = ?`
    )
    .get(id);

  res.json({ appointment: updated });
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

  const updated = db
    .prepare(
      `SELECT a.*, u.full_name AS patient_name, u.email AS patient_email, u.phone_display AS patient_phone
       FROM appointments a JOIN users u ON a.patient_id = u.id
       WHERE a.id = ?`
    )
    .get(id);

  res.json({ appointment: updated });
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
    res.status(400).json({ error: 'Clinic is closed on Sundays.' });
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

  if (appt.status === 'Completed' || appt.status === 'Cancelled') {
    res.status(400).json({
      error: `Cannot reschedule an appointment that is ${appt.status.toLowerCase()}.`,
    });
    return;
  }

  const conflict = db
    .prepare(
      `SELECT id FROM appointments
       WHERE appointment_date = ? AND appointment_time = ?
         AND status IN ('Confirmed', 'Rescheduled')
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

  const updated = db
    .prepare(
      `SELECT a.*, u.full_name AS patient_name, u.email AS patient_email, u.phone_display AS patient_phone
       FROM appointments a JOIN users u ON a.patient_id = u.id
       WHERE a.id = ?`
    )
    .get(id);

  res.json({ appointment: updated });
});
