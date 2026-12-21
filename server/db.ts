import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { clinicConfig } from '../shared/clinicConfig.js';
import { hashPassword } from './auth.js';
import { getNextOpenDate, normalizeEmail, normalizePhone } from './utils/normalize.js';

export type AppointmentStatus =
  | 'Confirmed'
  | 'Rescheduled'
  | 'Completed'
  | 'Cancelled';

export interface DbUser {
  id: number;
  role: 'patient' | 'admin';
  full_name: string;
  email: string | null;
  phone_display: string | null;
  phone_normalized: string | null;
  password_hash: string;
  created_at: string;
}

export type BookingSource = 'online' | 'clinic';

export interface DbAppointment {
  id: number;
  patient_id: number;
  service_id: string;
  service_name: string;
  appointment_date: string;
  appointment_time: string;
  notes: string;
  status: AppointmentStatus;
  booking_source: BookingSource;
  previous_date: string | null;
  previous_time: string | null;
  admin_note: string;
  created_at: string;
  updated_at: string;
}

const dataDir = path.resolve(process.cwd(), 'server', 'data');
fs.mkdirSync(dataDir, { recursive: true });
const dbPath = path.join(dataDir, 'clinic.db');

export const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    role TEXT NOT NULL CHECK(role IN ('patient', 'admin')),
    full_name TEXT NOT NULL,
    email TEXT UNIQUE,
    phone_display TEXT,
    phone_normalized TEXT UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS appointments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    service_id TEXT NOT NULL,
    service_name TEXT NOT NULL,
    appointment_date TEXT NOT NULL,
    appointment_time TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL CHECK(status IN ('Confirmed', 'Rescheduled', 'Completed', 'Cancelled')),
    previous_date TEXT,
    previous_time TEXT,
    admin_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_active_appointment_slot
    ON appointments(appointment_date, appointment_time)
    WHERE status IN ('Confirmed', 'Rescheduled');
`);

// Safe additive migration for existing databases created before booking_source
const appointmentCols = db
  .prepare('PRAGMA table_info(appointments)')
  .all() as Array<{ name: string }>;
if (!appointmentCols.some((c) => c.name === 'booking_source')) {
  db.exec(
    `ALTER TABLE appointments ADD COLUMN booking_source TEXT NOT NULL DEFAULT 'online'`
  );
}

export function seedDatabaseIfEmpty(): void {
  const row = db.prepare('SELECT COUNT(*) AS count FROM users').get() as {
    count: number;
  };
  if (row.count > 0) return;

  const insertUser = db.prepare(`
    INSERT INTO users (role, full_name, email, phone_display, phone_normalized, password_hash)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const insertAppointment = db.prepare(`
    INSERT INTO appointments (
      patient_id, service_id, service_name, appointment_date, appointment_time,
      notes, status, previous_date, previous_time, admin_note
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const openDays = clinicConfig.booking.openDaysOfWeek;
  const now = new Date();

  const adminPass = hashPassword('DentistAdmin123!');
  insertUser.run(
    'admin',
    clinicConfig.dentist.name,
    'admin@luminadental.com',
    '(512) 555-0148',
    '5125550148',
    adminPass
  );

  const demoPhone = normalizePhone('5550192834');
  const patientPass = hashPassword('Patient123!');
  const demoPatientRes = insertUser.run(
    'patient',
    'Alex Rivera',
    normalizeEmail('patient@example.com'),
    demoPhone.display,
    demoPhone.normalized,
    patientPass
  );
  const demoPatientId = Number(demoPatientRes.lastInsertRowid);

  const mayaPhone = normalizePhone('5550147721');
  const mayaRes = insertUser.run(
    'patient',
    'Maya Lin',
    normalizeEmail('maya.lin@example.com'),
    mayaPhone.display,
    mayaPhone.normalized,
    hashPassword('MayaDemo123!')
  );
  const mayaId = Number(mayaRes.lastInsertRowid);

  const danielPhone = normalizePhone('5550183390');
  const danielRes = insertUser.run(
    'patient',
    'Daniel Okafor',
    normalizeEmail('daniel.okafor@example.com'),
    danielPhone.display,
    danielPhone.normalized,
    hashPassword('DanielDemo123!')
  );
  const danielId = Number(danielRes.lastInsertRowid);

  const hannahPhone = normalizePhone('5550164402');
  const hannahRes = insertUser.run(
    'patient',
    'Hannah Kowalski',
    normalizeEmail('hannah.k@example.com'),
    hannahPhone.display,
    hannahPhone.normalized,
    hashPassword('HannahDemo123!')
  );
  const hannahId = Number(hannahRes.lastInsertRowid);

  const todayOpen = getNextOpenDate(now, 0, openDays);
  const plusOneOpen = getNextOpenDate(now, 1, openDays);
  const plusTwoOpen = getNextOpenDate(now, 2, openDays);
  const plusFourOpen = getNextOpenDate(now, 4, openDays);
  const minusThreeOpen = getNextOpenDate(now, -3, openDays);
  const minusTenOpen = getNextOpenDate(now, -10, openDays);

  const services = clinicConfig.servicesSection.items;

  // Demo patient (Alex Rivera): 1 Confirmed, 1 Rescheduled, 1 Completed
  insertAppointment.run(
    demoPatientId,
    services[0].id,
    services[0].name,
    plusTwoOpen,
    '10:30 AM',
    'Routine 6-month checkup; slight cold sensitivity on lower left molar.',
    'Confirmed',
    null,
    null,
    ''
  );

  insertAppointment.run(
    demoPatientId,
    services[1].id,
    services[1].name,
    plusFourOpen,
    '02:45 PM',
    'Interested in sensitivity-free whitening before upcoming wedding.',
    'Rescheduled',
    plusOneOpen,
    '04:15 PM',
    'Rescheduled by Dr. Vance to allow an extended shade-matching consult.'
  );

  insertAppointment.run(
    demoPatientId,
    services[3].id,
    services[3].name,
    minusTenOpen,
    '09:45 AM',
    'Small composite touch-up on upper premolar.',
    'Completed',
    null,
    null,
    'Procedure completed smoothly with zero sensitivity.'
  );

  // Other patients for realistic Dentist/Admin dashboard
  insertAppointment.run(
    mayaId,
    services[0].id,
    services[0].name,
    todayOpen,
    '11:15 AM',
    'First visit to studio; prefers quiet room explanation.',
    'Confirmed',
    null,
    null,
    ''
  );

  insertAppointment.run(
    danielId,
    services[2].id,
    services[2].name,
    plusOneOpen,
    '02:00 PM',
    '3D aligner scan consultation.',
    'Confirmed',
    null,
    null,
    ''
  );

  insertAppointment.run(
    hannahId,
    services[5].id,
    services[5].name,
    todayOpen,
    '03:30 PM',
    'Minor chipped edge on front incisor.',
    'Confirmed',
    null,
    null,
    ''
  );

  insertAppointment.run(
    hannahId,
    services[0].id,
    services[0].name,
    minusThreeOpen,
    '12:00 PM',
    'Needed to travel out of town.',
    'Cancelled',
    null,
    null,
    'Cancelled by patient ahead of schedule.'
  );
}

seedDatabaseIfEmpty();
