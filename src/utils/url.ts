import type { RelicItem } from '../types/models';

/**
 * Turns what someone typed into a link that can be opened: adds https:// when there is no
 * scheme, and checks that the result parses. Returns null when it isn't a usable link.
 */
export function toWebUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  // Has a scheme already (https:, mailto:, ...). A bare "host:port" is not one.
  const hasScheme = /^[a-z][a-z0-9+.-]*:(\/\/|[^\d])/i.test(trimmed);
  const candidate = hasScheme ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (!['http:', 'https:', 'mailto:', 'tel:'].includes(parsed.protocol)) return null;
    if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && !parsed.hostname) return null;
    return candidate;
  } catch {
    return null;
  }
}

/** The site name and display type a link gets from its address. */
export function deriveLinkMeta(url: string): { source: string; type: RelicItem['type'] } {
  let source = 'Web';
  try {
    source = new URL(url).hostname.replace(/^www\./, '') || 'Web';
  } catch {
    // keep the fallback
  }
  const type = url.includes('medium') || url.includes('dev.to') ? 'article' : 'website';
  return { source, type };
}
