import 'dotenv/config';
import {
  getAdminAuth,
  getAdminFirestore,
  getFirebaseAdminInitError,
} from '../firebaseAdmin.js';

async function main() {
  const [, , emailArg, passwordArg] = process.argv;

  if (!emailArg || !emailArg.includes('@')) {
    console.error(
      'Usage: npm run set-admin -- <admin-email> [optional-password-to-create-user]'
    );
    process.exit(1);
  }

  const email = emailArg.trim().toLowerCase();
  const auth = getAdminAuth();
  if (!auth) {
    console.error(
      'Firebase Admin SDK is not initialized:',
      getFirebaseAdminInitError()
    );
    console.error(
      'Place your Firebase service account JSON at ./server/serviceAccountKey.json or set FIREBASE_SERVICE_ACCOUNT_PATH / FIREBASE_SERVICE_ACCOUNT_JSON.'
    );
    process.exit(1);
  }

  let userRecord;
  try {
    userRecord = await auth.getUserByEmail(email);
    console.log(`Found existing Firebase user: ${userRecord.uid} (${email})`);
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (code !== 'auth/user-not-found') {
      throw err;
    }

    if (!passwordArg || passwordArg.length < 6) {
      console.error(
        `No Firebase user found for ${email}. Pass a password (>= 6 chars) as the 2nd argument to create one, or create the user in Firebase Console first.`
      );
      process.exit(1);
    }

    userRecord = await auth.createUser({
      email,
      password: passwordArg,
      displayName: 'Clinic Administrator',
      emailVerified: true,
    });
    console.log(`Created Firebase admin user: ${userRecord.uid} (${email})`);
  }

  await auth.setCustomUserClaims(userRecord.uid, {
    admin: true,
    role: 'admin',
  });

  const firestore = getAdminFirestore();
  if (firestore) {
    await firestore
      .collection('users')
      .doc(userRecord.uid)
      .set(
        {
          uid: userRecord.uid,
          email,
          fullName: userRecord.displayName || 'Clinic Administrator',
          role: 'admin',
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
  }

  console.log(
    `Success! Assigned Firebase Custom Claims { admin: true, role: "admin" } to ${email} (${userRecord.uid}).`
  );
  console.log(
    'Note: If that user is currently signed in on the browser, sign out and back in to refresh their ID token claims.'
  );
}

main().catch((err) => {
  console.error('Failed to assign admin claim:', err);
  process.exit(1);
});
