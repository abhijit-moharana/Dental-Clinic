import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

// Your web app's Firebase configuration
export const firebaseConfig = {
  apiKey: 'AIzaSyAdDAys6lKRF6GDHrtyya49yn5HxopkTX4',
  authDomain: 'raj-dental-clinic-01.firebaseapp.com',
  projectId: 'raj-dental-clinic-01',
  storageBucket: 'raj-dental-clinic-01.firebasestorage.app',
  messagingSenderId: '428354675030',
  appId: '1:428354675030:web:ae8b580ee76bea995a76f7',
};

// Initialize Firebase (singleton-safe for HMR)
export const firebaseApp =
  getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const firebaseAuth = getAuth(firebaseApp);
export const firestoreDb = getFirestore(firebaseApp);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
