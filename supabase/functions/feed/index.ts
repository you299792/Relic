// Supabase Edge Function: fetches a news feed for the website, whose browser can't do so itself.
// Deploy: npx supabase functions deploy feed --project-ref <ref> --use-api
import { withSupabase } from 'npm:@supabase/server@1';

// Only the sites the app's Discover uses, so this can't be used to fetch anything else
const SITES = [
  'animenewsnetwork.com', 'arstechnica.com', 'bbci.co.uk', 'billboard.com', 'deadline.com', 'dezeen.com',
  'eonline.com', 'espn.com', 'fashionista.com', 'gamespot.com', 'harpersbazaar.com', 'hollywoodreporter.com',
  'ign.com', 'nasa.gov', 'nature.com', 'news.google.com', 'npr.org', 'pagesix.com', 'pitchfork.com',
  'rollingstone.com', 'sciencedaily.com', 'smashingmagazine.com', 'theverge.com', 'tmz.com',
  'trends.google.com', 'variety.com', 'vogue.com', 'wwd.com',
];
const MAX_BYTES = 6 * 1024 * 1024;
const MAX_REDIRECTS = 5;

function allowed(url: URL): boolean {
  return (
    url.protocol === 'https:' &&
    !url.port &&
    SITES.some((site) => url.hostname === site || url.hostname.endsWith(`.${site}`))
  );
}

async function fetchFeed(start: URL): Promise<string> {
  const signal = AbortSignal.timeout(9000);
  let url = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    // Redirects are followed by hand so each one is checked too
    const res = await fetch(url, { redirect: 'manual', signal, headers: { 'User-Agent': 'RelicFeed/1.0' } });
    const next = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
    if (next) {
      await res.body?.cancel();
      url = new URL(next, url);
      if (!allowed(url)) throw new Error(`Redirected to a site that isn't allowed: ${url.hostname}`);
      continue;
    }
    if (!res.ok || !res.body) throw new Error(`The feed answered ${res.status}`);
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let text = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return text;
      text += value;
      if (text.length > MAX_BYTES) {
        await reader.cancel();
        throw new Error('The feed is too large');
      }
    }
  }
  throw new Error('Too many redirects');
}

export default {
  // `auth: 'user'` rejects anyone who isn't signed in
  fetch: withSupabase({ auth: 'user' }, async (req) => {
    if (req.method !== 'POST') return Response.json({ error: 'Method not allowed' }, { status: 405 });
    let url: URL;
    try {
      url = new URL(String((await req.json()).url));
    } catch {
      return Response.json({ error: 'Send the address of a feed' }, { status: 400 });
    }
    if (!allowed(url)) return Response.json({ error: 'That site is not a Relic feed' }, { status: 400 });

    try {
      return new Response(await fetchFeed(url), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    } catch (err) {
      console.warn(`Could not fetch ${url.hostname}:`, err);
      return Response.json({ error: 'The feed could not be fetched' }, { status: 502 });
    }
  }),
};
