// X posts from the syndication endpoint X's own embeds read (cdn.syndication.twimg.com).
// Pure, no runtime imports, so scripts/check-x.mjs runs it under plain Node.
// DUPLICATED in worker/src/unfurl.ts: keep the two in step.
import type { Unfurl } from './unfurl';

/** The endpoint wants a token derived from the post id (the same formula as Vercel's react-tweet). */
export const xToken = (id: string) => ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '');

export const xPostId = (url: string) => url.match(/\/status(?:es)?\/(\d+)/)?.[1];

export const syndicationUrl = (id: string) => `https://cdn.syndication.twimg.com/tweet-result?id=${id}&lang=en&token=${xToken(id)}`;

type Variant = { content_type: string; url: string; bitrate?: number };

/** Card fields from a tweet-result answer; null for a deleted or protected post (a tombstone). */
export function fromSyndication(j: any): Unfurl | null {
  if (!j?.user?.screen_name || typeof j.text !== 'string') return null;
  let text: string = j.text;
  for (const u of j.entities?.urls ?? []) text = text.replace(u.url, u.display_url);
  // What's left on t.co is the media link; X escapes only these three entities.
  text = text.replace(/\s*https?:\/\/t\.co\/\S+/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
  const m = j.mediaDetails?.[0]; // a photo, or a video/GIF whose media_url_https is the poster
  const mp4 = ((m?.video_info?.variants ?? []) as Variant[])
    .filter((v) => v.content_type === 'video/mp4')
    .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))[0];
  const who = {
    author: j.user.name,
    handle: '@' + j.user.screen_name,
    // The post's avatar rides in icon: X's logo on the meta line comes from SourceMark, not the favicon.
    icon: j.user.profile_image_url_https?.replace('_normal.', '_200x200.'),
  };
  // An X Article: the post itself is only its t.co link, so the card comes from the article.
  const a = j.article;
  if (a?.title) {
    const cover = a.cover_media?.media_info;
    return {
      ...who, title: a.title, text: a.preview_text?.trim() || undefined, ogType: 'article',
      image: cover?.original_img_url, w: cover?.original_img_width, h: cover?.original_img_height,
    };
  }
  return {
    ...who,
    // A clip is typed Video, whose card captions with the title (as TikTok's description does).
    title: mp4 && text ? text : undefined,
    text: text || undefined,
    image: m?.media_url_https,
    w: m?.original_info?.width,
    h: m?.original_info?.height,
    video: mp4?.url,
    duration: mp4 ? m.video_info.duration_millis : undefined,
  };
}
