import fs from 'node:fs';
import path from 'node:path';
import {
  cert,
  getApp,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from 'firebase-admin/app';
import { getAuth, type Auth, type DecodedIdToken } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'raj-dental-clinic-01';

let initializedApp: App | null = null;
let initError: string | null = null;

function resolveServiceAccount(): ServiceAccount | null {
  const inlineJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (inlineJson) {
    return JSON.parse(inlineJson) as ServiceAccount;
  }

  const candidatePaths = [
    process.env.FIREBASE_SERVICE_ACCOUNT_PATH,
    process.env.GOOGLE_APPLICATION_CREDENTIALS,
    path.resolve(process.cwd(), 'server', 'serviceAccountKey.json'),
  ].filter((p): p is string => Boolean(p && p.trim().length > 0));

  for (const candidate of candidatePaths) {
    const abs = path.isAbsolute(candidate)
      ? candidate
      : path.resolve(process.cwd(), candidate);
    if (fs.existsSync(abs)) {
      const raw = fs.readFileSync(abs, 'utf8');
      return JSON.parse(raw) as ServiceAccount;
    }
  }

  return null;
}

export function initFirebaseAdmin(): App | null {
  if (initializedApp) return initializedApp;
  if (getApps().length > 0) {
    initializedApp = getApp();
    return initializedApp;
  }

  try {
    const serviceAccount = resolveServiceAccount();
    if (!serviceAccount) {
      initError =
        'Firebase Admin Service Account key not found. Set FIREBASE_SERVICE_ACCOUNT_JSON or place server/serviceAccountKey.json.';
      return null;
    }

    initializedApp = initializeApp({
      credential: cert(serviceAccount),
      projectId: PROJECT_ID,
    });
    initError = null;
    return initializedApp;
  } catch (err) {
    initError =
      err instanceof Error ? err.message : 'Failed to initialize Firebase Admin SDK.';
    return null;
  }
}

export function isFirebaseAdminConfigured(): boolean {
  return initFirebaseAdmin() !== null;
}

export function getFirebaseAdminInitError(): string | null {
  initFirebaseAdmin();
  return initError;
}

export function getAdminAuth(): Auth | null {
  const app = initFirebaseAdmin();
  return app ? getAuth(app) : null;
}

export function getAdminFirestore(): Firestore | null {
  const app = initFirebaseAdmin();
  return app ? getFirestore(app) : null;
}

export function hasAdminClaim(decoded: DecodedIdToken): boolean {
  return decoded.admin === true || decoded.role === 'admin';
}

export async function verifyIdTokenWithAdmin(
  idToken: string
): Promise<DecodedIdToken | null> {
  const auth = getAdminAuth();
  if (!auth) return null;
  return auth.verifyIdToken(idToken, true);
}
