import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  GoogleAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth';
import { getAuthInstance } from './firebase';

interface AuthState {
  user: User | null;
  loading: boolean;
  error: string | null;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
}

export const AuthContext = createContext<AuthState | null>(null);

const isIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/**
 * iPhones use the redirect flow: home-screen apps can't return from a popup, and in-app
 * browsers (WhatsApp, Instagram…) open the popup as a separate tab that loses its state.
 */
function preferRedirect(): boolean {
  return isIOS();
}

const FALLBACK_TO_REDIRECT = new Set([
  'auth/popup-blocked',
  'auth/operation-not-supported-in-this-environment',
  'auth/web-storage-unsupported',
]);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const auth = getAuthInstance();
    getRedirectResult(auth).catch((e: { code?: string; message?: string }) => setError(friendlyError(e)));
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
  }, []);

  const signIn = async () => {
    setError(null);
    const auth = getAuthInstance();
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      if (preferRedirect()) return await signInWithRedirect(auth, provider);
      await signInWithPopup(auth, provider);
    } catch (e) {
      const code = (e as { code?: string }).code ?? '';
      if (FALLBACK_TO_REDIRECT.has(code)) return signInWithRedirect(auth, provider);
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
      setError(friendlyError(e as { code?: string; message?: string }));
    }
  };

  const signOut = () => fbSignOut(getAuthInstance());

  return <AuthContext.Provider value={{ user, loading, error, signIn, signOut }}>{children}</AuthContext.Provider>;
}

function friendlyError(e: { code?: string; message?: string }): string {
  switch (e.code) {
    case 'auth/network-request-failed':
      return 'No internet connection. Connect and try again.';
    case 'auth/web-storage-unsupported':
    case 'auth/missing-initial-state':
    case 'auth/operation-not-supported-in-this-environment':
      return 'Sign-in didn’t finish in this browser. Open the link in Safari or Chrome and try again.';
    default:
      return e.message ?? 'Sign-in failed. Please try again.';
  }
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
}
