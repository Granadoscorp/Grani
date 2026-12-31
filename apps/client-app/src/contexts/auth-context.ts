import { createContext, useContext } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import type { UserProfile } from '../types/profile';

export interface AuthActionResult {
  error: string | null;
}

export interface SignUpResult extends AuthActionResult {
  needsEmailConfirmation: boolean;
}

export interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  authLoading: boolean;
  profileLoading: boolean;
  authError: string | null;
  profileError: string | null;
  signIn: (email: string, password: string) => Promise<AuthActionResult>;
  signUp: (params: {
    email: string;
    password: string;
    fullName: string;
  }) => Promise<SignUpResult>;
  signOut: () => Promise<AuthActionResult>;
  savePhone: (phone: string) => Promise<AuthActionResult>;
  saveProfile: (fullName: string, phone: string) => Promise<AuthActionResult>;
  saveAvatar: (file: File) => Promise<AuthActionResult>;
  refreshProfile: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe usarse dentro de un AuthProvider.');
  }
  return context;
}
