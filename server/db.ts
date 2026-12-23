import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { clinicConfig } from '../shared/clinicConfig.js';
import { hashPassword } from './auth.js';
import { getNextOpenDate, normalizeEmail, normalizePhone } from './utils/normalize.js';

export type AppointmentStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Rescheduled'
  | 'Completed'
  | 'Cancelled'
  | 'Rejected';

export type EnquiryStatus = 'New' | 'Contacted' | 'Resolved';

export interface DbUser {
  id: number;
  firebase_uid: string | null;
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

export interface DbService {
  id: string;
  name: string;
  duration_minutes: number;
  summary: string;
  icon: string;
  is_active: number;
  sort_order: number;
  updated_at: string;
}

export interface DbReview {
  id: string;
  patient_name: string;
  treatment: string;
  rating: number;
  quote: string;
  visit_label: string;
  published: number;
  created_at: string;
}

export interface DbEnquiry {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  message: string;
  status: EnquiryStatus;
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
    firebase_uid TEXT UNIQUE,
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
    status TEXT NOT NULL CHECK(status IN ('Pending', 'Confirmed', 'Rescheduled', 'Completed', 'Cancelled', 'Rejected')),
    booking_source TEXT NOT NULL DEFAULT 'online',
    previous_date TEXT,
    previous_time TEXT,
    admin_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS services (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    duration_minutes INTEGER NOT NULL DEFAULT 45,
    summary TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT 'shield',
    is_active INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS reviews (
    id TEXT PRIMARY KEY,
    patient_name TEXT NOT NULL,
    treatment TEXT NOT NULL,
    rating INTEGER NOT NULL DEFAULT 5 CHECK(rating BETWEEN 1 AND 5),
    quote TEXT NOT NULL,
    visit_label TEXT NOT NULL DEFAULT 'Recently',
    published INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS enquiries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'New' CHECK(status IN ('New', 'Contacted', 'Resolved')),
    admin_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// Safe migrations for pre-existing local SQLite databases
const userCols = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
if (!userCols.some((c) => c.name === 'firebase_uid')) {
  db.exec('ALTER TABLE users ADD COLUMN firebase_uid TEXT');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_firebase_uid ON users(firebase_uid) WHERE firebase_uid IS NOT NULL');
}

const appointmentCols = db
  .prepare('PRAGMA table_info(appointments)')
  .all() as Array<{ name: string }>;
if (!appointmentCols.some((c) => c.name === 'booking_source')) {
  db.exec(
    `ALTER TABLE appointments ADD COLUMN booking_source TEXT NOT NULL DEFAULT 'online'`
  );
}

const apptMaster = db
  .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'appointments'`)
  .get() as { sql: string } | undefined;

if (apptMaster?.sql && !apptMaster.sql.includes("'Rejected'")) {
  db.exec(`
    PRAGMA foreign_keys = OFF;
    BEGIN TRANSACTION;
    CREATE TABLE appointments_v2 (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      service_id TEXT NOT NULL,
      service_name TEXT NOT NULL,
      appointment_date TEXT NOT NULL,
      appointment_time TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('Pending', 'Confirmed', 'Rescheduled', 'Completed', 'Cancelled', 'Rejected')),
      booking_source TEXT NOT NULL DEFAULT 'online',
      previous_date TEXT,
      previous_time TEXT,
      admin_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    INSERT INTO appointments_v2 (
      id, patient_id, service_id, service_name, appointment_date, appointment_time,
      notes, status, booking_source, previous_date, previous_time, admin_note, created_at, updated_at
    )
    SELECT
      id, patient_id, service_id, service_name, appointment_date, appointment_time,
      notes, status, booking_source, previous_date, previous_time, admin_note, created_at, updated_at
    FROM appointments;
    DROP TABLE appointments;
    ALTER TABLE appointments_v2 RENAME TO appointments;
    COMMIT;
    PRAGMA foreign_keys = ON;
  `);
}

db.exec(`
  DROP INDEX IF EXISTS idx_active_appointment_slot;
  CREATE UNIQUE INDEX IF NOT EXISTS idx_active_appointment_slot
    ON appointments(appointment_date, appointment_time)
    WHERE status IN ('Pending', 'Confirmed', 'Rescheduled');
`);

export function seedServicesAndReviewsIfEmpty(): void {
  const svcCount = (
    db.prepare('SELECT COUNT(*) AS count FROM services').get() as { count: number }
  ).count;

  if (svcCount === 0) {
    const insertService = db.prepare(`
      INSERT INTO services (id, name, duration_minutes, summary, icon, is_active, sort_order)
      VALUES (?, ?, ?, ?, ?, 1, ?)
    `);
    clinicConfig.servicesSection.items.forEach((svc, idx) => {
      insertService.run(svc.id, svc.name, svc.durationMinutes, svc.summary, svc.icon, idx);
    });
  }

  const revCount = (
    db.prepare('SELECT COUNT(*) AS count FROM reviews').get() as { count: number }
  ).count;

  if (revCount === 0) {
    const insertReview = db.prepare(`
      INSERT INTO reviews (id, patient_name, treatment, rating, quote, visit_label, published)
      VALUES (?, ?, ?, ?, ?, ?, 1)
    `);
    clinicConfig.reviewsSection.items.forEach((rev) => {
      insertReview.run(rev.id, rev.patientName, rev.treatment, rev.rating, rev.quote, rev.visitLabel);
    });
  }
}

export function seedDatabaseIfEmpty(): void {
  seedServicesAndReviewsIfEmpty();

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

  const todayOpen = getNextOpenDate(now, 0, openDays);
  const plusOneOpen = getNextOpenDate(now, 1, openDays);
  const plusTwoOpen = getNextOpenDate(now, 2, openDays);
  const plusFourOpen = getNextOpenDate(now, 4, openDays);
  const minusTenOpen = getNextOpenDate(now, -10, openDays);

  const services = clinicConfig.servicesSection.items;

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
    '02:30 PM',
    'Interested in sensitivity-free whitening.',
    'Rescheduled',
    plusOneOpen,
    '04:00 PM',
    'Rescheduled by clinic for an extended consultation.'
  );

  insertAppointment.run(
    demoPatientId,
    services[3].id,
    services[3].name,
    minusTenOpen,
    '09:30 AM',
    'Alignment checkup.',
    'Completed',
    null,
    null,
    'Visit completed smoothly.'
  );

  insertAppointment.run(
    mayaId,
    services[0].id,
    services[0].name,
    todayOpen,
    '11:30 AM',
    'First visit to clinic.',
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
    '02:30 PM',
    'Dental implant consultation.',
    'Pending',
    null,
    null,
    ''
  );
}

seedDatabaseIfEmpty();
