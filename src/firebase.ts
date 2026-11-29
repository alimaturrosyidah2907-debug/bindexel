import {initializeApp} from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  enableIndexedDbPersistence,
  getDocFromServer,
  getFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({prompt: 'select_account'});

// Enable persistent auth & offline IndexedDB persistence safely
if (typeof window !== 'undefined') {
  setPersistence(auth, browserLocalPersistence).catch((err: unknown) => {
    console.warn('Auth persistence warning:', err);
  });
  enableIndexedDbPersistence(db).catch((err: unknown) => {
    const code = (err as {code?: string})?.code;
    if (code !== 'failed-precondition' && code !== 'unimplemented') {
      console.warn('Firestore offline persistence warning:', err);
    }
  });
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    return false;
  }
}

export function formatFirebaseAuthError(error: unknown): string {
  const code = (error as {code?: string})?.code || '';
  if (code === 'auth/popup-blocked') {
    return 'Jendela popup Google Login diblokir browser. Izinkan popup untuk situs ini lalu coba lagi.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Proses masuk Google dibatalkan sebelum selesai.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Domain aplikasi belum terdaftar pada otorisasi login Google.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Koneksi internet bermasalah saat menghubungi layanan Google Sign-In.';
  }
  if (code === 'auth/user-disabled') {
    return 'Akun Google ini sedang dinonaktifkan.';
  }
  return 'Gagal masuk dengan Google. Periksa izin popup atau koneksi internet Anda lalu coba lagi.';
}

export async function signInWithGooglePopup() {
  await setPersistence(auth, browserLocalPersistence);
  return signInWithPopup(auth, googleProvider);
}

export async function signOutUser() {
  return signOut(auth);
}
