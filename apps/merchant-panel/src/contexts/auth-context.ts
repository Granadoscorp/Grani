import { createContext, useContext } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import type { Merchant } from '@grani/shared';

export interface AuthActionResult {
  error: string | null;
}

export type EditableMerchantFields = Partial<
  Pick<
  Merchant,
  'name' | 'category' | 'address' | 'landmark' | 'phone' | 'is_open' | 'logo_url' | 'banner_url'
  >
>;

export interface MerchantUpdateResult extends AuthActionResult {
  merchant: Merchant | null;
}

export interface AuthContextValue {
  session: Session | null;
  user: User | null;
  merchants: Merchant[];
  authLoading: boolean;
  merchantsLoading: boolean;
  authError: string | null;
  merchantsError: string | null;
  signIn: (email: string, password: string) => Promise<AuthActionResult>;
  signOut: () => Promise<AuthActionResult>;
  refreshMerchants: () => void;
  updateMerchant: (
    merchantId: string,
    updates: EditableMerchantFields,
  ) => Promise<MerchantUpdateResult>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe usarse dentro de un AuthProvider.');
  }
  return context;
}
