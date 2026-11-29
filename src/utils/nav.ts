import type { Href } from 'expo-router';

/**
 * Builds a route that remembers where the user came from, so the destination
 * screen can send them back to exactly that screen (tab history is unreliable).
 */
export function withFrom(path: string, from: string, extra: Record<string, string> = {}): Href {
  const params = new URLSearchParams({ ...extra, from });
  return `${path}?${params.toString()}` as Href;
}

/**
 * Route to an item reached through related items. `from` stays the screen the
 * user started on; `trail` lists the item ids opened on the way, oldest first.
 * (Nesting full routes inside `from` isn't safe: Expo Router decodes params twice.)
 */
export function itemRoute(id: string, from: string, trail: string[]): Href {
  const extra: Record<string, string> = trail.length > 0 ? { trail: trail.join(',') } : {};
  return withFrom(`/item/${id}`, from, extra);
}
