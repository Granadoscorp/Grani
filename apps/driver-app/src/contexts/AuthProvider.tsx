import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { compressImage } from '@grani/ui';
import type { DriverProfile } from '../types/driver';
import { getAuthErrorMessage, getDataErrorMessage } from '../utils/errors';
import { AuthContext, type AuthActionResult, type AuthContextValue } from './auth-context';

const PROFILE_COLUMNS = 'id, role, full_name, phone, is_active, avatar_url';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface ProfileState {
  userId: string | null;
  profile: DriverProfile | null;
  error: string | null;
}

const EMPTY_PROFILE_STATE: ProfileState = {
  userId: null,
  profile: null,
  error: null,
};

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profileState, setProfileState] = useState<ProfileState>(EMPTY_PROFILE_STATE);
  const [profileReloadKey, setProfileReloadKey] = useState(0);

  const userId = session?.user.id ?? null;
  const isProfileCurrent = userId !== null && profileState.userId === userId;
  const profile = isProfileCurrent ? profileState.profile : null;
  const profileError = isProfileCurrent ? profileState.error : null;
  const profileLoading = userId !== null && !isProfileCurrent;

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

    // Update session synchronously inside the auth callback to avoid lock deadlocks.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!isMounted) return;
      setSession(nextSession);
      setAuthError(null);
      setAuthLoading(false);
      if (!nextSession) {
        setProfileState(EMPTY_PROFILE_STATE);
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

    async function fetchProfile(currentUserId: string) {
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select(PROFILE_COLUMNS)
          .eq('id', currentUserId)
          .single();

        if (isCancelled) return;

        if (error) {
          setProfileState({
            userId: currentUserId,
            profile: null,
            error: getDataErrorMessage(
              error,
              'No pudimos verificar los permisos de tu cuenta.',
            ),
          });
          return;
        }

        setProfileState({
          userId: currentUserId,
          profile: data as DriverProfile,
          error: null,
        });
      } catch (error) {
        if (isCancelled) return;
        setProfileState({
          userId: currentUserId,
          profile: null,
          error: getDataErrorMessage(error, 'No pudimos verificar los permisos de tu cuenta.'),
        });
      }
    }

    void fetchProfile(userId);

    return () => {
      isCancelled = true;
    };
  }, [userId, profileReloadKey]);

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
      setProfileState(EMPTY_PROFILE_STATE);
      return { error: null };
    } catch (error) {
      return { error: getAuthErrorMessage(error) };
    }
  }, []);

  const saveProfile = useCallback(
    async (fullName: string, phone: string): Promise<AuthActionResult> => {
      if (!userId) {
        return { error: 'Tu sesión expiró. Vuelve a iniciar sesión.' };
      }

      const normalizedName = fullName.trim();
      if (normalizedName.length < 2) {
        return { error: 'Ingresa tu nombre completo.' };
      }

      const trimmedPhone = phone.trim();
      if (trimmedPhone && !/^[+\d()\-\s]+$/.test(trimmedPhone)) {
        return { error: 'El teléfono solo puede contener números y separadores (+, -, espacios).' };
      }
      const phoneDigits = trimmedPhone.replace(/\D/g, '');
      if (trimmedPhone && (phoneDigits.length < 7 || phoneDigits.length > 15)) {
        return { error: 'Ingresa un número de teléfono válido (entre 7 y 15 dígitos).' };
      }

      try {
        const { data, error } = await supabase
          .from('profiles')
          .update({
            full_name: normalizedName,
            phone: trimmedPhone ? trimmedPhone.replace(/\s+/g, ' ') : null,
          })
          .eq('id', userId)
          .select(PROFILE_COLUMNS)
          .single();

        if (error) {
          return {
            error: getDataErrorMessage(error, 'No pudimos guardar tu perfil. Intenta nuevamente.'),
          };
        }

        setProfileState({ userId, profile: data as DriverProfile, error: null });
        return { error: null };
      } catch (error) {
        return {
          error: getDataErrorMessage(error, 'No pudimos guardar tu perfil. Intenta nuevamente.'),
        };
      }
    },
    [userId],
  );

  const saveAvatar = useCallback(
    async (file: File): Promise<AuthActionResult> => {
      if (!userId) {
        return { error: 'Tu sesión expiró. Vuelve a iniciar sesión.' };
      }

      try {
        const blob = await compressImage(file, 512);
        const filePath = `${userId}/avatar.webp`;
        const bucket = supabase.storage.from('user-avatars');
        const { error: uploadError } = await bucket.upload(filePath, blob, {
          cacheControl: '3600',
          contentType: blob.type,
          upsert: true,
        });

        if (uploadError) {
          return { error: `No pudimos subir tu foto: ${uploadError.message}` };
        }

        const { data: publicData } = bucket.getPublicUrl(filePath);
        const publicUrl = `${publicData.publicUrl}?t=${Date.now()}`;
        const { data, error } = await supabase
          .from('profiles')
          .update({ avatar_url: publicUrl })
          .eq('id', userId)
          .select(PROFILE_COLUMNS)
          .single();

        if (error) {
          return {
            error: getDataErrorMessage(
              error,
              'La foto se subió, pero no pudimos guardarla en tu perfil.',
            ),
          };
        }

        setProfileState({ userId, profile: data as DriverProfile, error: null });
        return { error: null };
      } catch (error) {
        return {
          error: getDataErrorMessage(error, 'No pudimos procesar o subir tu foto.'),
        };
      }
    },
    [userId],
  );

  const refreshProfile = useCallback(() => {
    setProfileState(EMPTY_PROFILE_STATE);
    setProfileReloadKey((key) => key + 1);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      authLoading,
      profileLoading,
      authError,
      profileError,
      signIn,
      signOut,
      saveProfile,
      saveAvatar,
      refreshProfile,
    }),
    [
      session,
      profile,
      authLoading,
      profileLoading,
      authError,
      profileError,
      signIn,
      signOut,
      saveProfile,
      saveAvatar,
      refreshProfile,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
