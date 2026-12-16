import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  GoogleAuthProvider,
  User,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Firestore,
  doc,
  getDoc,
  getFirestore,
  onSnapshot,
  setDoc,
} from 'firebase/firestore';
import { PlannerState } from '../types/planner';

export interface FirebaseConfigInput {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

const LOCAL_STATE_KEY = 'studypulse_planner_state_v1';
const CUSTOM_FIREBASE_CFG_KEY = 'studypulse_firebase_cfg_v1';

export function getEnvFirebaseConfig(): FirebaseConfigInput | null {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;
  const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN;
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
  const appId = import.meta.env.VITE_FIREBASE_APP_ID;

  if (apiKey && authDomain && projectId && appId) {
    return {
      apiKey,
      authDomain,
      projectId,
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
      appId,
    };
  }

  try {
    const raw = localStorage.getItem(CUSTOM_FIREBASE_CFG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as FirebaseConfigInput;
      if (parsed.apiKey && parsed.authDomain && parsed.projectId && parsed.appId) {
        return parsed;
      }
    }
  } catch {
    // ignore invalid stored config
  }
  return null;
}

export function saveCustomFirebaseConfig(cfg: FirebaseConfigInput | null): void {
  if (!cfg) {
    localStorage.removeItem(CUSTOM_FIREBASE_CFG_KEY);
    return;
  }
  localStorage.setItem(CUSTOM_FIREBASE_CFG_KEY, JSON.stringify(cfg));
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

export function getFirebaseClients(): {
  configured: boolean;
  app: FirebaseApp | null;
  auth: Auth | null;
  db: Firestore | null;
} {
  const cfg = getEnvFirebaseConfig();
  if (!cfg) {
    return { configured: false, app: null, auth: null, db: null };
  }
  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApps()[0] : initializeApp(cfg);
    cachedAuth = getAuth(cachedApp);
    cachedDb = getFirestore(cachedApp);
  }
  return { configured: true, app: cachedApp, auth: cachedAuth, db: cachedDb };
}

export function loadLocalState(): PlannerState | null {
  try {
    const raw = localStorage.getItem(LOCAL_STATE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PlannerState;
  } catch {
    return null;
  }
}

export function saveLocalState(state: PlannerState): void {
  try {
    localStorage.setItem(LOCAL_STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function subscribeAuth(callback: (user: User | null) => void): () => void {
  const { auth } = getFirebaseClients();
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle(): Promise<User> {
  const { auth } = getFirebaseClients();
  if (!auth) throw new Error('Firebase is not configured yet.');
  const provider = new GoogleAuthProvider();
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function signInEmail(email: string, password: string): Promise<User> {
  const { auth } = getFirebaseClients();
  if (!auth) throw new Error('Firebase is not configured yet.');
  const res = await signInWithEmailAndPassword(auth, email, password);
  return res.user;
}

export async function signUpEmail(email: string, password: string): Promise<User> {
  const { auth } = getFirebaseClients();
  if (!auth) throw new Error('Firebase is not configured yet.');
  const res = await createUserWithEmailAndPassword(auth, email, password);
  return res.user;
}

export async function signOutFirebase(): Promise<void> {
  const { auth } = getFirebaseClients();
  if (!auth) return;
  await signOut(auth);
}

export async function fetchUserPlannerState(uid: string): Promise<PlannerState | null> {
  const { db } = getFirebaseClients();
  if (!db) return null;
  const ref = doc(db, 'users', uid, 'planner', 'state');
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return snap.data() as PlannerState;
}

export async function saveUserPlannerState(
  uid: string,
  state: PlannerState
): Promise<void> {
  const { db } = getFirebaseClients();
  if (!db) return;
  const ref = doc(db, 'users', uid, 'planner', 'state');
  await setDoc(
    ref,
    {
      ...state,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
}

export function subscribeUserPlannerState(
  uid: string,
  onData: (state: PlannerState) => void,
  onError: (err: Error) => void
): () => void {
  const { db } = getFirebaseClients();
  if (!db) return () => {};
  const ref = doc(db, 'users', uid, 'planner', 'state');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        onData(snap.data() as PlannerState);
      }
    },
    (err) => onError(err)
  );
}
