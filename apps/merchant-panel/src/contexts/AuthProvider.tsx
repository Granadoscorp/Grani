import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { Merchant } from '@grani/shared';
import { supabase } from '../lib/supabase';
import { getAuthErrorMessage, getDataErrorMessage } from '../utils/errors';
import {
  AuthContext,
  type AuthActionResult,
  type AuthContextValue,
  type EditableMerchantFields,
  type MerchantUpdateResult,
} from './auth-context';

const MERCHANT_COLUMNS =
  'id, owner_id, zone_id, name, category, address, landmark, phone, is_open, is_active, logo_url, banner_url';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface MerchantsState {
  userId: string | null;
  items: Merchant[];
  error: string | null;
}

const EMPTY_MERCHANTS_STATE: MerchantsState = {
  userId: null,
  items: [],
  error: null,
};

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const [merchantsState, setMerchantsState] = useState<MerchantsState>(EMPTY_MERCHANTS_STATE);
  const [merchantsReloadKey, setMerchantsReloadKey] = useState(0);

  const userId = session?.user.id ?? null;
  const isMerchantsCurrent = userId !== null && merchantsState.userId === userId;
  const merchants = useMemo(
    () => (isMerchantsCurrent ? merchantsState.items : []),
    [isMerchantsCurrent, merchantsState.items],
  );
  const merchantsError = isMerchantsCurrent ? merchantsState.error : null;
  const merchantsLoading = userId !== null && !isMerchantsCurrent;

  useEffect(() => {
    let isMounted = true;

    async function loadInitialSession() {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (!isMounted) return;

        if (error) {
          setAuthError(getAuthErrorMessage(error));
          setSession(null);
        } else {
          setAuthError(null);
          setSession(data.session);
        }
      } catch (error) {
        if (!isMounted) return;
        setAuthError(getAuthErrorMessage(error));
        setSession(null);
      } finally {
        if (isMounted) {
          setAuthLoading(false);
        }
      }
    }

    void loadInitialSession();

    // Keep state updates synchronous inside the auth listener to prevent deadlocks.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!isMounted) return;
      setSession(nextSession);
      setAuthError(null);
      setAuthLoading(false);
      if (!nextSession) {
        setMerchantsState(EMPTY_MERCHANTS_STATE);
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!userId) return;

    let isCancelled = false;

    async function loadOwnedMerchants(currentUserId: string) {
      try {
        const { data, error } = await supabase
          .from('merchants')
          .select(MERCHANT_COLUMNS)
          .eq('owner_id', currentUserId)
          .order('name', { ascending: true });

        if (isCancelled) return;

        if (error) {
          setMerchantsState({
            userId: currentUserId,
            items: [],
            error: getDataErrorMessage(
              error,
              'No pudimos verificar los comercios asignados a tu cuenta.',
            ),
          });
          return;
        }

        setMerchantsState({
          userId: currentUserId,
          items: (data ?? []) as Merchant[],
          error: null,
        });
      } catch (error) {
        if (isCancelled) return;
        setMerchantsState({
          userId: currentUserId,
          items: [],
          error: getDataErrorMessage(
            error,
            'No pudimos verificar los comercios asignados a tu cuenta.',
          ),
        });
      }
    }

    void loadOwnedMerchants(userId);

    return () => {
      isCancelled = true;
    };
  }, [userId, merchantsReloadKey]);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthActionResult> => {
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      return { error: 'Ingresa tu correo electrónico.' };
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      return { error: 'Ingresa un correo electrónico válido.' };
    }
    if (!password) {
      return { error: 'Ingresa tu contraseña.' };
    }

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (error) {
        return { error: getAuthErrorMessage(error) };
      }

      return { error: null };
    } catch (error) {
      return { error: getAuthErrorMessage(error) };
    }
  }, []);

  const signOut = useCallback(async (): Promise<AuthActionResult> => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        return { error: getAuthErrorMessage(error) };
      }
      setMerchantsState(EMPTY_MERCHANTS_STATE);
      return { error: null };
    } catch (error) {
      return { error: getAuthErrorMessage(error) };
    }
  }, []);

  const refreshMerchants = useCallback(() => {
    setMerchantsState(EMPTY_MERCHANTS_STATE);
    setMerchantsReloadKey((key) => key + 1);
  }, []);

  const updateMerchant = useCallback(
    async (
      merchantId: string,
      updates: EditableMerchantFields,
    ): Promise<MerchantUpdateResult> => {
      if (!userId) {
        return { error: 'Tu sesión expiró. Vuelve a iniciar sesión.', merchant: null };
      }

      try {
        const { data, error } = await supabase
          .from('merchants')
          .update(updates)
          .eq('id', merchantId)
          .eq('owner_id', userId)
          .select(MERCHANT_COLUMNS)
          .single();

        if (error) {
          return {
            error: getDataErrorMessage(error, 'No pudimos guardar la configuración del comercio.'),
            merchant: null,
          };
        }

        const merchant = data as Merchant;
        setMerchantsState((current) => ({
          ...current,
          items: current.items.map((item) => (item.id === merchantId ? merchant : item)),
        }));
        return { error: null, merchant };
      } catch (error) {
        return {
          error: getDataErrorMessage(error, 'No pudimos guardar la configuración del comercio.'),
          merchant: null,
        };
      }
    },
    [userId],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      merchants,
      authLoading,
      merchantsLoading,
      authError,
      merchantsError,
      signIn,
      signOut,
      refreshMerchants,
      updateMerchant,
    }),
    [
      session,
      merchants,
      authLoading,
      merchantsLoading,
      authError,
      merchantsError,
      signIn,
      signOut,
      refreshMerchants,
      updateMerchant,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
