import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  getRedirectResult, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut, type User,
} from 'firebase/auth';
import { getDoc } from 'firebase/firestore';
import { auth, googleProvider } from '../firebase';
import { refs } from './api';

interface AuthState {
  user: User | null;
  loading: boolean;
  isAdmin: boolean;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    getRedirectResult(auth).catch(() => undefined);
    return onAuthStateChanged(auth, async (u) => {
      setUser(u);
      let admin = false;
      if (u) {
        // config/admins is readable only by admins, so a successful read means "is admin".
        try {
          admin = (await getDoc(refs.admins())).exists();
        } catch {
          admin = false;
        }
      }
      setIsAdmin(admin);
      setLoading(false);
    });
  }, []);

  const value: AuthState = {
    user,
    loading,
    isAdmin,
    async signIn() {
      try {
        await signInWithPopup(auth, googleProvider);
      } catch (e) {
        const code = (e as { code?: string }).code ?? '';
        if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
          await signInWithRedirect(auth, googleProvider);
        } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
          throw e;
        }
      }
    },
    signOut: () => signOut(auth),
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}
