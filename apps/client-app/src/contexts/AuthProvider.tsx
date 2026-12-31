import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { compressImage } from '@grani/ui';
import type { UserProfile } from '../types/profile';
import { getAuthErrorMessage, getDataErrorMessage } from '../utils/errors';
import {
  normalizeEmail,
  normalizePhone,
  validateEmail,
  validateFullName,
  validatePassword,
  validatePhone,
} from '../utils/validation';
import {
  AuthContext,
  type AuthActionResult,
  type AuthContextValue,
  type SignUpResult,
} from './auth-context';

const PROFILE_COLUMNS = 'id, role, full_name, phone, is_active, avatar_url';

interface ProfileState {
  userId: string | null;
  profile: UserProfile | null;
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
  const [profileReloadCount, setProfileReloadCount] = useState(0);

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

    // Update session state synchronously inside the listener to avoid
    // blocking Supabase's internal auth lock with nested REST calls.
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
            error: getDataErrorMessage(error, 'No pudimos cargar tu perfil. Intenta nuevamente.'),
          });
          return;
        }

        setProfileState({
          userId: currentUserId,
          profile: data as UserProfile,
          error: null,
        });
      } catch (error) {
        if (isCancelled) return;
        setProfileState({
          userId: currentUserId,
          profile: null,
          error: getDataErrorMessage(error, 'No pudimos cargar tu perfil. Intenta nuevamente.'),
        });
      }
    }

    void fetchProfile(userId);

    return () => {
      isCancelled = true;
    };
  }, [userId, profileReloadCount]);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthActionResult> => {
    const emailError = validateEmail(email);
    if (emailError) return { error: emailError };

    const passwordError = validatePassword(password, false);
    if (passwordError) return { error: passwordError };

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: normalizeEmail(email),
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

  const signUp = useCallback(
    async ({
      email,
      password,
      fullName,
    }: {
      email: string;
      password: string;
      fullName: string;
    }): Promise<SignUpResult> => {
      const nameError = validateFullName(fullName);
      if (nameError) return { error: nameError, needsEmailConfirmation: false };

      const emailError = validateEmail(email);
      if (emailError) return { error: emailError, needsEmailConfirmation: false };

      const passwordError = validatePassword(password, true);
      if (passwordError) return { error: passwordError, needsEmailConfirmation: false };

      try {
        const { data, error } = await supabase.auth.signUp({
          email: normalizeEmail(email),
          password,
          options: {
            data: {
              full_name: fullName.trim(),
            },
          },
        });

        if (error) {
          return { error: getAuthErrorMessage(error), needsEmailConfirmation: false };
        }

        const needsEmailConfirmation = Boolean(data.user && !data.session);
        return { error: null, needsEmailConfirmation };
      } catch (error) {
        return { error: getAuthErrorMessage(error), needsEmailConfirmation: false };
      }
    },
    [],
  );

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

  const savePhone = useCallback(
    async (phone: string): Promise<AuthActionResult> => {
      if (!userId) {
        return { error: 'Tu sesión expiró. Vuelve a iniciar sesión.' };
      }

      const validationError = validatePhone(phone);
      if (validationError) {
        return { error: validationError };
      }

      const normalized = normalizePhone(phone);

      try {
        const { data, error } = await supabase
          .from('profiles')
          .update({ phone: normalized })
          .eq('id', userId)
          .select(PROFILE_COLUMNS)
          .single();

        if (error) {
          return {
            error: getDataErrorMessage(
              error,
              'No pudimos guardar tu número de teléfono. Intenta nuevamente.',
            ),
          };
        }

        setProfileState({
          userId,
          profile: data as UserProfile,
          error: null,
        });
        return { error: null };
      } catch (error) {
        return {
          error: getDataErrorMessage(
            error,
            'No pudimos guardar tu número de teléfono. Intenta nuevamente.',
          ),
        };
      }
    },
    [userId],
  );

  const saveProfile = useCallback(
    async (fullName: string, phone: string): Promise<AuthActionResult> => {
      if (!userId) {
        return { error: 'Tu sesión expiró. Vuelve a iniciar sesión.' };
      }

      const nameError = validateFullName(fullName);
      if (nameError) return { error: nameError };

      const phoneError = validatePhone(phone);
      if (phoneError) return { error: phoneError };

      try {
        const { data, error } = await supabase
          .from('profiles')
          .update({ full_name: fullName.trim(), phone: normalizePhone(phone) })
          .eq('id', userId)
          .select(PROFILE_COLUMNS)
          .single();

        if (error) {
          return {
            error: getDataErrorMessage(error, 'No pudimos guardar tu perfil. Intenta nuevamente.'),
          };
        }

        setProfileState({ userId, profile: data as UserProfile, error: null });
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

        setProfileState({ userId, profile: data as UserProfile, error: null });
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
    setProfileReloadCount((count) => count + 1);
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
      signUp,
      signOut,
      savePhone,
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
      signUp,
      signOut,
      savePhone,
      saveProfile,
      saveAvatar,
      refreshProfile,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
