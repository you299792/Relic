import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from './supabase';

// Lets the sign-in browser window close itself on web
WebBrowser.maybeCompleteAuthSession();

/**
 * The app link Supabase sends people back to: relic://… in a build, exp://… in Expo Go.
 * Expo Go can't open relic://, so it gets the dev server's address instead.
 */
export function authRedirectUrl(path: string): string {
  const hostUri = Constants.expoGoConfig ? Constants.expoConfig?.hostUri : null;
  return hostUri ? `exp://${hostUri}/--/${path}` : Linking.createURL(path);
}

/** Reads a `?a=b` query and a `#a=b` fragment from a link into one map. */
export function linkParams(url: string): Record<string, string> {
  const params: Record<string, string> = {};
  const [beforeHash, hash = ''] = url.split('#');
  const query = beforeHash.includes('?') ? beforeHash.slice(beforeHash.indexOf('?') + 1) : '';
  for (const part of [query, hash]) {
    new URLSearchParams(part).forEach((value, key) => {
      params[key] = value;
    });
  }
  return params;
}

// A code works once, and both the browser window and the app's own routing can receive the same link
const exchanges = new Map<string, Promise<string | null>>();

/** Turns the link Supabase redirected back to into a signed-in session. Returns an error message, or null. */
export async function sessionFromUrl(url: string): Promise<string | null> {
  const params = linkParams(url);
  if (params.error || params.error_description) {
    return params.error_description ?? params.error ?? 'Sign in failed.';
  }
  if (params.code) {
    const code = params.code;
    let exchange = exchanges.get(code);
    if (!exchange) {
      exchange = supabase.auth.exchangeCodeForSession(code).then(({ error }) => error?.message ?? null);
      exchanges.set(code, exchange);
    }
    return exchange;
  }
  if (params.access_token && params.refresh_token) {
    const { error } = await supabase.auth.setSession({
      access_token: params.access_token,
      refresh_token: params.refresh_token,
    });
    return error?.message ?? null;
  }
  return 'This link is invalid or has expired.';
}

/** Opens the provider's sign-in page in a browser window and waits for it to come back to the app. */
export async function signInWithBrowser(
  provider: 'google'
): Promise<{ error: string | null; cancelled: boolean }> {
  const redirectTo = authRedirectUrl('login');
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error || !data.url) return { error: error?.message ?? 'Could not start sign in.', cancelled: false };

  // The addresses carry the one-time sign-in code, so they are only logged while developing
  if (__DEV__) console.log(`[auth] ${provider} redirectTo=${redirectTo}`);
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (__DEV__) console.log(`[auth] browser closed: ${result.type}${'url' in result ? ` url=${result.url}` : ''}`);
  if (result.type !== 'success') return { error: null, cancelled: true };
  return { error: await sessionFromUrl(result.url), cancelled: false };
}
