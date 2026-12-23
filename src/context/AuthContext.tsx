import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { apiRequest } from '@/lib/api';
import { firebaseAuth } from '@/lib/firebase';
import {
  getPatientProfileFromFirestore,
  logoutFirebase,
} from '@/lib/firebaseService';
import type { AuthUser } from '@/types/clinic';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  setUser: React.Dispatch<React.SetStateAction<AuthUser | null>>;
  refreshUser: () => Promise<AuthUser | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      // 1. Check Express session first (covers Dentist/Admin and backend patients)
      const res = await apiRequest<{ user: AuthUser | null }>('/api/auth/me').catch(
        () => ({ user: null })
      );
      if (res.user) {
        if (res.user.role === 'patient' && firebaseAuth.currentUser) {
          const fbProfile = await getPatientProfileFromFirestore(
            firebaseAuth.currentUser
          );
          const merged: AuthUser = {
            ...res.user,
            uid: firebaseAuth.currentUser.uid,
            fullName: res.user.fullName || fbProfile.fullName,
          };
          setUser(merged);
          return merged;
        }
        setUser(res.user);
        return res.user;
      }

      // 2. Check active Firebase Auth user (works standalone too)
      if (firebaseAuth.currentUser) {
        const fbUser = await getPatientProfileFromFirestore(firebaseAuth.currentUser);
        setUser(fbUser);
        return fbUser;
      }

      setUser(null);
      return null;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let settled = false;

    const unsubscribe = onAuthStateChanged(firebaseAuth, async (fbUser) => {
      try {
        const backendRes = await apiRequest<{ user: AuthUser | null }>(
          '/api/auth/me'
        ).catch(() => ({ user: null }));

        if (backendRes.user?.role === 'admin') {
          setUser(backendRes.user);
        } else if (fbUser) {
          const tokenRes = await fbUser.getIdTokenResult().catch(() => null);
          const hasAdminClaim =
            tokenRes?.claims?.admin === true || tokenRes?.claims?.role === 'admin';
          const fbProfile = await getPatientProfileFromFirestore(fbUser);
          setUser({
            ...fbProfile,
            role: hasAdminClaim ? 'admin' : fbProfile.role,
            id: backendRes.user?.id || 0,
          });
        } else if (backendRes.user) {
          setUser(backendRes.user);
        } else {
          setUser(null);
        }
      } finally {
        settled = true;
        setLoading(false);
      }
    });

    // Safety fallback if Firebase auth listener takes unusually long
    const fallbackTimer = window.setTimeout(() => {
      if (!settled) {
        void refreshUser();
      }
    }, 2500);

    return () => {
      window.clearTimeout(fallbackTimer);
      unsubscribe();
    };
  }, [refreshUser]);

  const logout = useCallback(async () => {
    await apiRequest<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    }).catch(() => {});
    await logoutFirebase().catch(() => {});
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, setUser, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
