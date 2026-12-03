import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const GOOGLE_DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.activity',
  'https://www.googleapis.com/auth/drive.activity.readonly',
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/drive.apps.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.install',
  'https://www.googleapis.com/auth/drive.meet.readonly',
  'https://www.googleapis.com/auth/drive.metadata',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/drive.photos.readonly',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.scripts',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/spreadsheets.readonly',
  'https://www.googleapis.com/auth/webmasters',
  'https://www.googleapis.com/auth/webmasters.readonly',
  'https://www.googleapis.com/auth/analytics.readonly',
] as const;

export const GOOGLE_SEO_SCOPES = [
  'https://www.googleapis.com/auth/webmasters',
  'https://www.googleapis.com/auth/webmasters.readonly',
  'https://www.googleapis.com/auth/analytics.readonly',
] as const;

export const GOOGLE_WORKSPACE_SCOPES = GOOGLE_DRIVE_SCOPES;

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
const firestoreDbId = (firebaseConfig as { firestoreDatabaseId?: string })
  .firestoreDatabaseId;
export const db = firestoreDbId ? getFirestore(app, firestoreDbId) : getFirestore(app);

export const basicGoogleAuthProvider = new GoogleAuthProvider();
basicGoogleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export const googleAuthProvider = new GoogleAuthProvider();
for (const scope of GOOGLE_WORKSPACE_SCOPES) {
  googleAuthProvider.addScope(scope);
}
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export const googleSeoAuthProvider = new GoogleAuthProvider();
for (const scope of GOOGLE_SEO_SCOPES) {
  googleSeoAuthProvider.addScope(scope);
}
googleSeoAuthProvider.setCustomParameters({ prompt: 'select_account' });

// Strict in-memory Google Workspace OAuth access token cache (never localStorage/sessionStorage)
let cachedAccessToken: string | null = null;
let isSigningIn = false;
const tokenListeners = new Set<(hasToken: boolean) => void>();

function setInMemoryAccessToken(token: string | null) {
  cachedAccessToken = token;
  const has = Boolean(token);
  tokenListeners.forEach((cb) => cb(has));
}

export function subscribeDriveTokenState(cb: (hasToken: boolean) => void): () => void {
  tokenListeners.add(cb);
  cb(Boolean(cachedAccessToken));
  return () => {
    tokenListeners.delete(cb);
  };
}

export function getDriveAccessToken(): string | null {
  return cachedAccessToken;
}

export function hasDriveAccessToken(): boolean {
  return Boolean(cachedAccessToken);
}

export function initAuth(
  onAuthSuccess?: (user: User, token: string | null) => void,
  onAuthCleared?: () => void
) {
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      if (onAuthSuccess) {
        onAuthSuccess(user, cachedAccessToken);
      }
    } else if (!isSigningIn) {
      setInMemoryAccessToken(null);
      if (onAuthCleared) {
        onAuthCleared();
      }
    }
  });
}

export function getFriendlyAuthErrorMessage(err: unknown): {
  code: string;
  message: string;
  isPopupIssue: boolean;
} {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return {
      code,
      isPopupIssue: true,
      message:
        'Google sign-in popup was closed or blocked before completing. If you are viewing inside an embedded preview, open the Admin Portal in a full browser tab and try again. (تم إغلاق أو حظر نافذة تسجيل الدخول — يُفضّل فتح لوحة التحكم في تبويب مستقل والمحاولة مرة أخرى)',
    };
  }
  if (code === 'auth/popup-blocked') {
    return {
      code,
      isPopupIssue: true,
      message:
        'Your browser blocked the Google sign-in popup. Allow popups for this site or open the Admin Portal in a new browser tab.',
    };
  }
  if (code === 'auth/unauthorized-domain') {
    return {
      code,
      isPopupIssue: true,
      message:
        'This domain is not yet authorized in Firebase Authentication. Open the primary app URL or add this hostname in Firebase Console → Authentication → Settings → Authorized domains.',
    };
  }
  if (code === 'auth/operation-not-allowed') {
    return {
      code,
      isPopupIssue: false,
      message:
        'This sign-in method is not enabled in Firebase Authentication. Please sign in with Google.',
    };
  }
  return {
    code,
    isPopupIssue: false,
    message: err instanceof Error ? err.message : 'Google sign-in failed. Please try again.',
  };
}

export async function googleSignInAdmin(): Promise<{ user: User }> {
  if (isSigningIn) {
    throw new Error('A sign-in window is already open. Please finish signing in there.');
  }
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, basicGoogleAuthProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      setInMemoryAccessToken(credential.accessToken);
    }
    return { user: result.user };
  } finally {
    isSigningIn = false;
  }
}

export async function googleSignInWithDrive(): Promise<{
  user: User;
  accessToken: string | null;
}> {
  if (isSigningIn) {
    throw new Error('A sign-in window is already open. Please finish signing in there.');
  }
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, googleAuthProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const accessToken = credential?.accessToken ?? null;
    setInMemoryAccessToken(accessToken);
    return { user: result.user, accessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function googleSignInWithSeo(): Promise<{
  user: User;
  accessToken: string | null;
}> {
  if (isSigningIn) {
    throw new Error('A sign-in window is already open. Please finish signing in there.');
  }
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, googleSeoAuthProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const accessToken = credential?.accessToken ?? null;
    if (accessToken) {
      setInMemoryAccessToken(accessToken);
    }
    return { user: result.user, accessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function logoutFirebaseAndDrive(): Promise<void> {
  setInMemoryAccessToken(null);
  await signOut(auth);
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
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;
export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
};
