import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../utils/supabase';
import { authRedirectUrl } from '../utils/auth-link';

interface AuthResult {
  error: string | null;
}

interface SignUpResult extends AuthResult {
  /** True when the account was created but the email must be confirmed before signing in. */
  needsConfirmation: boolean;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  /** True until the saved session (if any) has been read. */
  loading: boolean;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (name: string, email: string, password: string) => Promise<SignUpResult>;
  signOut: () => Promise<AuthResult>;
  resetPassword: (email: string) => Promise<AuthResult>;
  /** Sets a new password for the signed-in account (used after following a reset link). */
  updatePassword: (password: string) => Promise<AuthResult>;
  /** Changes the password after checking the current one. */
  changePassword: (currentPassword: string, password: string) => Promise<AuthResult>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (mounted) setSession(data.session);
      })
      .catch((err) => console.error('Failed to read the saved session:', err))
      .finally(() => {
        if (mounted) setLoading(false);
      });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
    });

    // Tokens only refresh while the app is in the foreground
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') supabase.auth.startAutoRefresh();
      else supabase.auth.stopAutoRefresh();
    });
    supabase.auth.startAutoRefresh();

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
      appState.remove();
      supabase.auth.stopAutoRefresh();
    };
  }, []);

  const signIn = useCallback<AuthContextValue['signIn']>(async (email, password) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    return { error: error?.message ?? null };
  }, []);

  const signUp = useCallback<AuthContextValue['signUp']>(async (name, email, password) => {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      // Read by the database trigger that creates the profile
      options: { data: { display_name: name.trim() } },
    });
    if (error) return { error: error.message, needsConfirmation: false };
    return { error: null, needsConfirmation: !data.session };
  }, []);

  const signOut = useCallback<AuthContextValue['signOut']>(async () => {
    const { error } = await supabase.auth.signOut();
    return { error: error?.message ?? null };
  }, []);

  const resetPassword = useCallback<AuthContextValue['resetPassword']>(async (email) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: authRedirectUrl('reset-password'),
    });
    return { error: error?.message ?? null };
  }, []);

  const updatePassword = useCallback<AuthContextValue['updatePassword']>(async (password) => {
    // `has_password` is remembered because an account made with Google doesn't otherwise show it has one
    const { error } = await supabase.auth.updateUser({ password, data: { has_password: true } });
    return { error: error?.message ?? null };
  }, []);

  const email = session?.user.email;
  const changePassword = useCallback<AuthContextValue['changePassword']>(
    async (currentPassword, password) => {
      if (!email) return { error: 'Sign in again to change your password.' };
      // Signing in again proves the current password, whatever the project's settings require
      const check = await supabase.auth.signInWithPassword({ email, password: currentPassword });
      if (check.error) {
        const wrong = check.error.code === 'invalid_credentials';
        return { error: wrong ? 'Your current password is incorrect.' : check.error.message };
      }
      const { error } = await supabase.auth.updateUser({
        password,
        current_password: currentPassword,
        data: { has_password: true },
      });
      return { error: error?.message ?? null };
    },
    [email]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      signIn,
      signUp,
      signOut,
      resetPassword,
      updatePassword,
      changePassword,
    }),
    [session, loading, signIn, signUp, signOut, resetPassword, updatePassword, changePassword]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
