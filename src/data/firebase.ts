import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserPopupRedirectResolver,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  initializeAuth,
  type Auth,
} from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';

/**
 * Sign-in must run on the same domain the app is opened from. Safari (iPhone, and in-app
 * browsers such as WhatsApp's) keeps each site's storage separate, so a sign-in handled on
 * another domain comes back with "missing initial state". Firebase Hosting serves the sign-in
 * handler on both of its domains, so on those use the current one; elsewhere (local dev) use .env.
 */
function authDomain(): string | undefined {
  const host = typeof location === 'undefined' ? '' : location.hostname;
  if (host.endsWith('.web.app') || host.endsWith('.firebaseapp.com')) return location.host;
  return import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined;
}

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: authDomain(),
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
};

export const firebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

if (firebaseConfigured) {
  app = initializeApp(config);
  auth = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence],
    popupRedirectResolver: browserPopupRedirectResolver,
  });
  // Offline-first: all reads come from / writes go to an IndexedDB cache and sync when online.
  db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    ignoreUndefinedProperties: true,
  });
}

export function getAuthInstance(): Auth {
  if (!auth) throw new Error('Firebase is not configured');
  return auth;
}

export function getDb(): Firestore {
  if (!db) throw new Error('Firebase is not configured');
  return db;
}
