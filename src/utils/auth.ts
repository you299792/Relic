import type { User } from '@supabase/supabase-js';

export const MIN_PASSWORD_LENGTH = 8;

/** False for an account that has only ever signed in with Google. */
export function hasPassword(user: User): boolean {
  return !!user.user_metadata?.has_password || !!user.identities?.some((i) => i.provider === 'email');
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
