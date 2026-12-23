import { Router } from 'express';
import { z } from 'zod';
import { clinicConfig } from '../../shared/clinicConfig.js';
import { requireAuth, type AuthenticatedRequest } from '../auth.js';
import { db, type DbAppointment } from '../db.js';
import { formatIsoDate } from '../utils/normalize.js';

export const appointmentRouter = Router();

function isValidClinicDate(dateStr: string): {
  valid: boolean;
  reason?: string;
} {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return { valid: false, reason: 'Invalid date format.' };
  }

  const [y, m, d] = dateStr.split('-').map(Number);
  const parsed = new Date(y, m - 1, d, 12, 0, 0, 0);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getFullYear() !== y ||
    parsed.getMonth() !== m - 1 ||
    parsed.getDate() !== d
  ) {
    return { valid: false, reason: 'Invalid calendar date.' };
  }

  const todayStr = formatIsoDate(new Date());
  if (dateStr < todayStr) {
    return { valid: false, reason: 'Please select today or a future date.' };
  }

  const maxDate = new Date();
  maxDate.setDate(maxDate.getDate() + clinicConfig.booking.maxAdvanceDays);
  const maxDateStr = formatIsoDate(maxDate);
  if (dateStr > maxDateStr) {
    return {
      valid: false,
      reason: `Appointments can be booked up to ${clinicConfig.booking.maxAdvanceDays} days ahead.`,
    };
  }

  const dayOfWeek = parsed.getDay();
  if (!clinicConfig.booking.openDaysOfWeek.includes(dayOfWeek)) {
    return { valid: false, reason: 'The clinic is closed on the selected date.' };
  }

  return { valid: true };
}

appointmentRouter.get('/availability', (req, res) => {
  const dateStr = String(req.query.date || '');
  const excludeId = Number(req.query.excludeId || 0);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    res.status(400).json({ error: 'Valid YYYY-MM-DD date query is required.' });
    return;
  }

  const [y, m, d] = dateStr.split('-').map(Number);
  const parsed = new Date(y, m - 1, d, 12, 0, 0, 0);
  const isOpenDay = clinicConfig.booking.openDaysOfWeek.includes(parsed.getDay());

  const rows = db
    .prepare(
      `SELECT appointment_time FROM appointments
       WHERE appointment_date = ?
         AND status IN ('Pending', 'Confirmed', 'Rescheduled')
         AND id != ?`
    )
    .all(dateStr, Number.isFinite(excludeId) ? excludeId : 0) as Array<{
    appointment_time: string;
  }>;

  const bookedSlots = rows.map((r) => r.appointment_time);
  res.json({
    date: dateStr,
    isOpenDay,
    bookedSlots,
    allSlots: clinicConfig.booking.timeSlots,
  });
});

appointmentRouter.get('/my', requireAuth('patient'), (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT * FROM appointments
       WHERE patient_id = ?
       ORDER BY appointment_date DESC, appointment_time ASC`
    )
    .all(req.user!.id) as unknown as DbAppointment[];

  res.json({ appointments: rows });
});

const createAppointmentSchema = z.object({
  serviceId: z.string().trim().min(1, 'Please choose a dental service.'),
  appointmentDate: z.string().trim().min(1, 'Please pick a preferred date.'),
  appointmentTime: z.string().trim().min(1, 'Please select a time slot.'),
  notes: z.string().trim().max(500).optional().default(''),
});

appointmentRouter.post('/', requireAuth('patient'), (req: AuthenticatedRequest, res) => {
  const parsed = createAppointmentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid booking details.',
    });
    return;
  }

  const { serviceId, appointmentDate, appointmentTime, notes } = parsed.data;
  const dbService = db
    .prepare('SELECT id, name FROM services WHERE id = ? AND is_active = 1')
    .get(serviceId) as { id: string; name: string } | undefined;
  const configService = clinicConfig.servicesSection.items.find(
    (s) => s.id === serviceId
  );
  const service = dbService || configService;
  if (!service) {
    res.status(400).json({ error: 'Selected dental service is not recognized.' });
    return;
  }

  const dateCheck = isValidClinicDate(appointmentDate);
  if (!dateCheck.valid) {
    res.status(400).json({ error: dateCheck.reason });
    return;
  }

  if (!clinicConfig.booking.timeSlots.includes(appointmentTime)) {
    res.status(400).json({ error: 'Selected time slot is unavailable.' });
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
      error: 'This time slot was just reserved. Please select another available slot.',
    });
    return;
  }

  try {
    const result = db
      .prepare(
        `INSERT INTO appointments (
           patient_id, service_id, service_name, appointment_date, appointment_time, notes, status
         ) VALUES (?, ?, ?, ?, ?, ?, 'Confirmed')`
      )
      .run(
        req.user!.id,
        service.id,
        service.name,
        appointmentDate,
        appointmentTime,
        notes
      );

    const created = db
      .prepare('SELECT * FROM appointments WHERE id = ?')
      .get(Number(result.lastInsertRowid)) as unknown as DbAppointment;

    res.status(201).json({ appointment: created });
  } catch (err) {
    const message = err instanceof Error ? err.message : '';
    if (message.includes('UNIQUE')) {
      res.status(409).json({
        error: 'This time slot is already booked. Please choose another time.',
      });
      return;
    }
    throw err;
  }
});

appointmentRouter.patch(
  '/:id/cancel',
  requireAuth('patient'),
  (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid appointment ID.' });
      return;
    }

    const appt = db
      .prepare('SELECT * FROM appointments WHERE id = ? AND patient_id = ?')
      .get(id, req.user!.id) as DbAppointment | undefined;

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
        error: `Cannot cancel an appointment that is already ${appt.status.toLowerCase()}.`,
      });
      return;
    }

    db.prepare(
      `UPDATE appointments
       SET status = 'Cancelled', updated_at = datetime('now')
       WHERE id = ?`
    ).run(id);

    const updated = db
      .prepare('SELECT * FROM appointments WHERE id = ?')
      .get(id) as unknown as DbAppointment;

    res.json({ appointment: updated });
  }
);
