import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { apiRequest } from '@/lib/api';
import { firebaseAuth, firestoreDb, googleProvider } from '@/lib/firebase';
import type {
  AdminAppointment,
  AppointmentStatus,
  AuthUser,
  PatientAppointment,
} from '@/types/clinic';

export function normalizePhoneClient(raw?: string | null): {
  normalized: string | null;
  display: string | null;
} {
  if (!raw) return { normalized: null, display: null };
  const trimmed = raw.trim();
  if (!trimmed) return { normalized: null, display: null };
  let digits = trimmed.replace(/\D/g, '');
  if (!digits) return { normalized: null, display: null };
  if (digits.length === 11 && digits.startsWith('1')) {
    digits = digits.slice(1);
  }
  const display =
    digits.length === 10
      ? `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`
      : trimmed;
  return { normalized: digits, display };
}

const PHONE_ALIAS_DOMAIN = '@patients.rajdentalcare.app';

export function phoneToAliasEmail(digits: string): string {
  return `phone_${digits}${PHONE_ALIAS_DOMAIN}`;
}

export function isAliasEmail(email?: string | null): boolean {
  return Boolean(email && email.endsWith(PHONE_ALIAS_DOMAIN));
}

export function mapFirebaseError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email or phone already exists. Please sign in instead.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password should be at least 6 characters.';
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'Invalid email/phone or password. Please check and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/operation-not-allowed':
      return 'This sign-in provider is not enabled yet in Firebase Authentication.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Please allow popups and try again.';
    case 'permission-denied':
      return 'Firestore permissions denied. Please check your Cloud Firestore security rules.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed.';
  }
}

export async function savePatientProfileToFirestore(
  fbUser: FirebaseUser,
  details: {
    fullName: string;
    email?: string | null;
    phone?: string | null;
  }
): Promise<AuthUser> {
  const cleanEmail = details.email?.trim().toLowerCase() || null;
  const { normalized: phoneNorm, display: phoneDisplay } = normalizePhoneClient(
    details.phone
  );

  const authEmail =
    cleanEmail ||
    (fbUser.email && !isAliasEmail(fbUser.email) ? fbUser.email.toLowerCase() : null);

  await setDoc(
    doc(firestoreDb, 'users', fbUser.uid),
    {
      uid: fbUser.uid,
      role: 'patient',
      fullName: details.fullName.trim(),
      email: authEmail,
      phone: phoneDisplay,
      phoneNormalized: phoneNorm,
      loginEmail: fbUser.email || authEmail || null,
      updatedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    },
    { merge: true }
  );

  return {
    id: 0,
    uid: fbUser.uid,
    role: 'patient',
    fullName: details.fullName.trim(),
    email: authEmail,
    phone: phoneDisplay,
  };
}

export async function getPatientProfileFromFirestore(
  fbUser: FirebaseUser
): Promise<AuthUser> {
  const fallbackEmail =
    fbUser.email && !isAliasEmail(fbUser.email) ? fbUser.email : null;
  try {
    const snap = await getDoc(doc(firestoreDb, 'users', fbUser.uid));
    if (snap.exists()) {
      const data = snap.data() as {
        fullName?: string;
        email?: string | null;
        phone?: string | null;
        role?: 'patient' | 'admin';
      };
      return {
        id: 0,
        uid: fbUser.uid,
        role: data.role || 'patient',
        fullName: data.fullName || fbUser.displayName || 'Patient',
        email: data.email ?? fallbackEmail,
        phone: data.phone ?? null,
      };
    }
  } catch {
    // Fall back to Firebase Auth user metadata if Firestore read fails
  }

  return {
    id: 0,
    uid: fbUser.uid,
    role: 'patient',
    fullName: fbUser.displayName || fallbackEmail || 'Patient',
    email: fallbackEmail,
    phone: null,
  };
}

async function syncPatientSessionWithBackend(
  fbUser: FirebaseUser,
  extra?: { fullName?: string; phone?: string | null }
): Promise<AuthUser | null> {
  try {
    const idToken = await fbUser.getIdToken();
    const res = await apiRequest<{ user: AuthUser }>(
      '/api/auth/patient/firebase-session',
      {
        method: 'POST',
        body: JSON.stringify({
          idToken,
          fullName: extra?.fullName || fbUser.displayName || undefined,
          phone: extra?.phone || fbUser.phoneNumber || undefined,
        }),
      }
    );
    return res.user;
  } catch {
    return null;
  }
}

export async function registerPatientWithFirebase(params: {
  fullName: string;
  email?: string;
  phone?: string;
  password: string;
}): Promise<AuthUser> {
  const cleanEmail = params.email?.trim().toLowerCase() || '';
  const { normalized: phoneNorm } = normalizePhoneClient(params.phone);

  if (!cleanEmail && (!phoneNorm || phoneNorm.length < 7)) {
    throw new Error('Please provide either an email address or a valid phone number.');
  }

  const firebaseAuthEmail = cleanEmail || phoneToAliasEmail(phoneNorm!);
  const cred = await createUserWithEmailAndPassword(
    firebaseAuth,
    firebaseAuthEmail,
    params.password
  );

  await updateProfile(cred.user, { displayName: params.fullName.trim() });

  const firestoreUser = await savePatientProfileToFirestore(cred.user, {
    fullName: params.fullName,
    email: cleanEmail || null,
    phone: params.phone || null,
  });

  const backendUser = await syncPatientSessionWithBackend(cred.user, {
    fullName: params.fullName,
    phone: params.phone || null,
  });

  return backendUser ? { ...firestoreUser, id: backendUser.id } : firestoreUser;
}

export async function loginPatientWithFirebase(params: {
  identifier: string;
  password: string;
}): Promise<AuthUser> {
  const trimmed = params.identifier.trim();
  let loginEmail = trimmed.toLowerCase();

  if (!trimmed.includes('@')) {
    const { normalized } = normalizePhoneClient(trimmed);
    if (!normalized) {
      throw new Error('Please enter a valid email address or phone number.');
    }

    let matchedLoginEmail: string | null = null;
    try {
      const q = query(
        collection(firestoreDb, 'users'),
        where('phoneNormalized', '==', normalized)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        const docData = snap.docs[0].data() as {
          loginEmail?: string | null;
          email?: string | null;
        };
        matchedLoginEmail = docData.loginEmail || docData.email || null;
      }
    } catch {
      // Fall through to phone alias email
    }

    loginEmail = matchedLoginEmail || phoneToAliasEmail(normalized);
  }

  const cred = await signInWithEmailAndPassword(
    firebaseAuth,
    loginEmail,
    params.password
  );

  const idTokenResult = await cred.user.getIdTokenResult();
  if (
    idTokenResult.claims.admin === true ||
    idTokenResult.claims.role === 'admin'
  ) {
    await signOut(firebaseAuth);
    throw new Error(
      'This is an Administrator account. Please sign in through the Dentist / Admin portal.'
    );
  }

  const firestoreUser = await getPatientProfileFromFirestore(cred.user);
  const backendUser = await syncPatientSessionWithBackend(cred.user);
  return backendUser ? { ...firestoreUser, id: backendUser.id } : firestoreUser;
}

export async function loginPatientWithGoogle(): Promise<AuthUser> {
  const cred = await signInWithPopup(firebaseAuth, googleProvider);
  const idTokenResult = await cred.user.getIdTokenResult();

  if (
    idTokenResult.claims.admin === true ||
    idTokenResult.claims.role === 'admin'
  ) {
    await signOut(firebaseAuth);
    throw new Error(
      'Administrator accounts must sign in through the Dentist / Admin portal.'
    );
  }

  const existing = await getDoc(doc(firestoreDb, 'users', cred.user.uid)).catch(
    () => null
  );

  const firestoreUser =
    existing && existing.exists()
      ? await savePatientProfileToFirestore(cred.user, {
          fullName:
            (existing.data() as { fullName?: string }).fullName ||
            cred.user.displayName ||
            cred.user.email ||
            'Patient',
          email: cred.user.email,
          phone:
            (existing.data() as { phone?: string | null }).phone ||
            cred.user.phoneNumber,
        })
      : await savePatientProfileToFirestore(cred.user, {
          fullName: cred.user.displayName || cred.user.email || 'Patient',
          email: cred.user.email,
          phone: cred.user.phoneNumber,
        });

  const backendUser = await syncPatientSessionWithBackend(cred.user, {
    fullName: firestoreUser.fullName,
    phone: firestoreUser.phone,
  });

  return backendUser ? { ...firestoreUser, id: backendUser.id } : firestoreUser;
}

/**
 * Secure Admin Authentication using Firebase Email/Password + Custom Claims,
 * verified server-side by the Firebase Admin SDK.
 */
export async function loginAdminWithFirebase(params: {
  email: string;
  password: string;
}): Promise<AuthUser> {
  const cred = await signInWithEmailAndPassword(
    firebaseAuth,
    params.email.trim().toLowerCase(),
    params.password
  );

  const idTokenResult = await cred.user.getIdTokenResult(true);
  const hasAdmin =
    idTokenResult.claims.admin === true || idTokenResult.claims.role === 'admin';

  if (!hasAdmin) {
    await signOut(firebaseAuth);
    throw new Error(
      'Access denied. Your account does not have Administrator privileges.'
    );
  }

  const res = await apiRequest<{ user: AuthUser }>(
    '/api/auth/admin/firebase-login',
    {
      method: 'POST',
      body: JSON.stringify({ idToken: idTokenResult.token }),
    }
  );

  return res.user;
}

export async function logoutFirebase(): Promise<void> {
  await signOut(firebaseAuth);
}

function stableNumericIdFromDocId(docId: string): number {
  let hash = 0;
  for (let i = 0; i < docId.length; i += 1) {
    hash = (hash * 31 + docId.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) + 100000;
}

function makeSlotLockId(dateStr: string, timeStr: string): string {
  return `${dateStr}_${timeStr.replace(/[^a-zA-Z0-9]/g, '')}`;
}

interface FirestoreApptDoc {
  patientUid?: string | null;
  patientId?: number | null;
  patientName?: string;
  patientEmail?: string | null;
  patientPhone?: string | null;
  serviceId?: string;
  serviceName?: string;
  appointmentDate?: string;
  appointmentTime?: string;
  notes?: string;
  status?: AppointmentStatus;
  bookingSource?: 'online' | 'clinic';
  previousDate?: string | null;
  previousTime?: string | null;
  adminNote?: string;
  createdAtIso?: string;
  updatedAtIso?: string;
}

function mapFirestoreDocToAppointment(
  docId: string,
  data: FirestoreApptDoc
): AdminAppointment {
  const nowIso = new Date().toISOString();
  return {
    id: stableNumericIdFromDocId(docId),
    firestore_id: docId,
    patient_id: data.patientId ?? 0,
    patient_name: data.patientName || 'Patient',
    patient_email: data.patientEmail ?? null,
    patient_phone: data.patientPhone ?? null,
    service_id: data.serviceId || '',
    service_name: data.serviceName || '',
    appointment_date: data.appointmentDate || '',
    appointment_time: data.appointmentTime || '',
    notes: data.notes || '',
    status: data.status || 'Confirmed',
    booking_source: data.bookingSource || 'online',
    previous_date: data.previousDate ?? null,
    previous_time: data.previousTime ?? null,
    admin_note: data.adminNote || '',
    created_at: data.createdAtIso || nowIso,
    updated_at: data.updatedAtIso || nowIso,
  };
}

export async function createFirestoreAppointment(params: {
  user: AuthUser;
  serviceId: string;
  serviceName: string;
  appointmentDate: string;
  appointmentTime: string;
  notes: string;
  bookingSource?: 'online' | 'clinic';
}): Promise<PatientAppointment> {
  const nowIso = new Date().toISOString();

  const bookedSlots = await getFirestoreBookedSlots(params.appointmentDate);
  if (bookedSlots.includes(params.appointmentTime)) {
    throw new Error(
      'This time slot was just reserved. Please select another available slot.'
    );
  }

  const docPayload: FirestoreApptDoc & {
    createdAt: ReturnType<typeof serverTimestamp>;
    updatedAt: ReturnType<typeof serverTimestamp>;
  } = {
    patientUid: params.user.uid || null,
    patientId: params.user.id || 0,
    patientName: params.user.fullName,
    patientEmail: params.user.email || null,
    patientPhone: params.user.phone || null,
    serviceId: params.serviceId,
    serviceName: params.serviceName,
    appointmentDate: params.appointmentDate,
    appointmentTime: params.appointmentTime,
    notes: params.notes,
    status: 'Confirmed',
    bookingSource: params.bookingSource || 'online',
    previousDate: null,
    previousTime: null,
    adminNote: '',
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const docRef = await addDoc(collection(firestoreDb, 'appointments'), docPayload);

  // Write non-PII slot lock so other signed-in users see availability under strict rules
  await setDoc(
    doc(
      firestoreDb,
      'slotLocks',
      makeSlotLockId(params.appointmentDate, params.appointmentTime)
    ),
    {
      appointmentDate: params.appointmentDate,
      appointmentTime: params.appointmentTime,
      status: 'Confirmed',
      updatedAt: serverTimestamp(),
    }
  ).catch(() => {});

  return mapFirestoreDocToAppointment(docRef.id, docPayload);
}

export async function getFirestoreBookedSlots(dateStr: string): Promise<string[]> {
  try {
    const q = query(
      collection(firestoreDb, 'slotLocks'),
      where('appointmentDate', '==', dateStr)
    );
    const snap = await getDocs(q);
    const slots: string[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as {
        appointmentTime?: string;
        status?: AppointmentStatus;
      };
      if (
        (data.status === 'Pending' ||
          data.status === 'Confirmed' ||
          data.status === 'Rescheduled') &&
        data.appointmentTime
      ) {
        slots.push(data.appointmentTime);
      }
    });
    return slots;
  } catch {
    return [];
  }
}

export async function getFirestoreAppointmentsForPatient(
  user: AuthUser
): Promise<PatientAppointment[]> {
  const results = new Map<string, PatientAppointment>();

  if (user.uid) {
    const qByUid = query(
      collection(firestoreDb, 'appointments'),
      where('patientUid', '==', user.uid)
    );
    const snap = await getDocs(qByUid);
    snap.forEach((d) => {
      results.set(d.id, mapFirestoreDocToAppointment(d.id, d.data() as FirestoreApptDoc));
    });
  }

  return Array.from(results.values()).sort((a, b) =>
    b.appointment_date.localeCompare(a.appointment_date)
  );
}

export async function cancelFirestoreAppointment(
  firestoreId: string
): Promise<PatientAppointment | null> {
  const ref = doc(firestoreDb, 'appointments', firestoreId);
  const nowIso = new Date().toISOString();
  await updateDoc(ref, {
    status: 'Cancelled',
    updatedAtIso: nowIso,
    updatedAt: serverTimestamp(),
  });
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  const data = snap.data() as FirestoreApptDoc;

  if (data.appointmentDate && data.appointmentTime) {
    await setDoc(
      doc(
        firestoreDb,
        'slotLocks',
        makeSlotLockId(data.appointmentDate, data.appointmentTime)
      ),
      {
        appointmentDate: data.appointmentDate,
        appointmentTime: data.appointmentTime,
        status: 'Cancelled',
        updatedAt: serverTimestamp(),
      }
    ).catch(() => {});
  }

  return mapFirestoreDocToAppointment(snap.id, data);
}

export async function getAllFirestoreAppointments(): Promise<AdminAppointment[]> {
  const snap = await getDocs(collection(firestoreDb, 'appointments'));
  return snap.docs.map((d) =>
    mapFirestoreDocToAppointment(d.id, d.data() as FirestoreApptDoc)
  );
}

export async function updateFirestoreAppointmentByAdmin(
  firestoreId: string,
  updates: {
    status: AppointmentStatus;
    appointmentDate?: string;
    appointmentTime?: string;
    previousDate?: string | null;
    previousTime?: string | null;
    adminNote?: string;
  }
): Promise<void> {
  const ref = doc(firestoreDb, 'appointments', firestoreId);
  const snap = await getDoc(ref);
  const prevData = snap.exists() ? (snap.data() as FirestoreApptDoc) : null;

  const payload: Record<string, unknown> = {
    status: updates.status,
    updatedAtIso: new Date().toISOString(),
    updatedAt: serverTimestamp(),
  };
  if (updates.appointmentDate !== undefined) {
    payload.appointmentDate = updates.appointmentDate;
  }
  if (updates.appointmentTime !== undefined) {
    payload.appointmentTime = updates.appointmentTime;
  }
  if (updates.previousDate !== undefined) {
    payload.previousDate = updates.previousDate;
  }
  if (updates.previousTime !== undefined) {
    payload.previousTime = updates.previousTime;
  }
  if (updates.adminNote !== undefined) {
    payload.adminNote = updates.adminNote;
  }
  await updateDoc(ref, payload);

  const date = updates.appointmentDate || prevData?.appointmentDate;
  const time = updates.appointmentTime || prevData?.appointmentTime;
  if (date && time) {
    await setDoc(doc(firestoreDb, 'slotLocks', makeSlotLockId(date, time)), {
      appointmentDate: date,
      appointmentTime: time,
      status: updates.status,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }
}

export async function submitFirestoreEnquiryFallback(params: {
  name: string;
  email: string | null;
  phone: string | null;
  message: string;
}): Promise<void> {
  await addDoc(collection(firestoreDb, 'enquiries'), {
    name: params.name,
    email: params.email,
    phone: params.phone,
    message: params.message,
    status: 'New',
    adminNote: '',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
}
