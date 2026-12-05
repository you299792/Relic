import { router, type Href } from 'expo-router';

/**
 * Goes back one screen, so the screen underneath keeps its place and the slide plays in reverse.
 * With nothing to go back to (a link opened the app, or it was restarted), opens `fallback` instead.
 */
export function goBackOr(fallback: Href) {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}

/** Returns to a screen that is already in the stack, or opens it when it isn't. */
export function returnTo(href: Href) {
  router.dismissTo(href);
}

/**
 * Builds a route that remembers where the user came from. Back normally just pops the
 * stack; this is the fallback for when there is nothing to go back to, such as a link
 * that opened the app straight onto the destination.
 */
export function withFrom(path: string, from: string, extra: Record<string, string> = {}): Href {
  const params = new URLSearchParams({ ...extra, from });
  return `${path}?${params.toString()}` as Href;
}
