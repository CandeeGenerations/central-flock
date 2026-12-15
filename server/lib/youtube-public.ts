// Public, read-only YouTube page fetches: the church channel's search results and a video's watch
// page. Nothing is sent and nothing is signed in, so these run in a sandbox too, like the oEmbed
// read in services/youtube-extract.ts (docs/conventions/outbound-calls.md).
//
// The parsing lives in services/devotion-backfill.ts, which tests it against saved page snippets.

/** The channel whose uploads carry the devotions ("From the Shepherd to the Sheep - #NNN - CBC"). */
export const DEVOTION_CHANNEL_HANDLE = '@cbcwoodbridgeva'

const HEADERS = {
  // YouTube answers a consent page to clients that look like bots; a plain browser UA and language
  // get the normal page with its ytInitialData.
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9',
  // Servers outside the US (Railway's included) get the cookie-consent wall instead of the page;
  // these cookies answer it the way "Reject all" does.
  Cookie: 'SOCS=CAI; CONSENT=PENDING+987',
}

async function getText(url: string): Promise<string> {
  const response = await fetch(url, {headers: HEADERS})
  if (!response.ok) throw new Error(`YouTube answered ${response.status} for ${url}`)
  return response.text()
}

/** The HTML of the channel's search results for `query`. */
export function fetchChannelSearchPage(query: string): Promise<string> {
  return getText(`https://www.youtube.com/${DEVOTION_CHANNEL_HANDLE}/search?query=${encodeURIComponent(query)}`)
}

/** The HTML of a video's watch page (its description, publish date and caption tracks). */
export function fetchWatchPage(videoId: string): Promise<string> {
  return getText(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`)
}
