// Media links that play inside the detail hero. Pure, no imports, so
// scripts/check-embed.mjs can run it under plain Node.

export type Embed = {
  site: 'youtube' | 'tiktok' | 'vimeo' | 'instagram';
  src: string;
  ratio: number; // height / width of the player box
};

const LANDSCAPE = 9 / 16;
const PORTRAIT = 16 / 9;

/** The player for a media link, or null when the link isn't one we can embed. */
export function embedFor(url: string | null | undefined): Embed | null {
  const m = url?.match(/^https?:\/\/([^/?#]+)([^?#]*)(\?[^#]*)?/i);
  if (!m) return null;
  const host = m[1].toLowerCase().replace(/^(www|m|mobile|music)\./, '');
  const path = m[2];
  const query = m[3] ?? '';

  if (host === 'youtube.com' || host === 'youtube-nocookie.com' || host === 'youtu.be') {
    const id = host === 'youtu.be'
      ? path.match(/^\/([\w-]{11})/)?.[1]
      : query.match(/[?&]v=([\w-]{11})/)?.[1] ?? path.match(/^\/(?:shorts|live|embed)\/([\w-]{11})/)?.[1];
    if (!id) return null;
    // autoplay: the player only mounts after the tap on the poster.
    return { site: 'youtube', src: `https://www.youtube-nocookie.com/embed/${id}?playsinline=1&autoplay=1`, ratio: path.startsWith('/shorts/') ? PORTRAIT : LANDSCAPE };
  }
  if (host === 'tiktok.com') {
    const id = path.match(/\/(?:video|embed\/v2|player\/v1)\/(\d+)/)?.[1];
    return id ? { site: 'tiktok', src: `https://www.tiktok.com/player/v1/${id}?autoplay=1`, ratio: PORTRAIT } : null;
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const id = path.match(/\/(\d{6,})(?:\/|$)/)?.[1];
    return id ? { site: 'vimeo', src: `https://player.vimeo.com/video/${id}?autoplay=1`, ratio: LANDSCAPE } : null;
  }
  if (host === 'instagram.com') {
    const [, kind, id] = path.match(/^\/(?:[\w.]+\/)?(reels?|p|tv)\/([\w-]+)/) ?? [];
    if (!id) return null;
    const reel = kind !== 'p';
    // shortcut: fixed box for Instagram's embed chrome (header + caption); measure the page if posts look cramped.
    return { site: 'instagram', src: `https://www.instagram.com/${reel ? 'reel' : 'p'}/${id}/embed`, ratio: reel ? 1.9 : 1.35 };
  }
  return null;
}

/** Share links that redirect to an embeddable page (TikTok's vm./vt. links). */
export const needsResolve = (url: string | null | undefined) => !!url && /^https?:\/\/(vm|vt)\.tiktok\.com\//i.test(url);

/** The page the WebView loads. YouTube refuses bare embeds with error 153, so the
 *  player sits in an iframe that sends a referrer (the WebView's baseUrl). */
export function embedHtml(src: string) {
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;height:100%;background:transparent;overflow:hidden}iframe{position:fixed;inset:0;width:100%;height:100%;border:0}</style>
</head><body><iframe src="${src}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></body></html>`;
}
