// Arrow-key focus over the grid and list (pure, so scripts/check-nav.mjs can test it). The grid is
// masonry, so "down" is the nearest card below by where it is drawn, not a fixed offset.
export type Rect = { id: string; left: number; top: number; right: number; bottom: number };
export type Dir = 'left' | 'right' | 'up' | 'down';

const centre = (r: Rect) => ({ x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 });

/** The card to move focus to, or null when nothing lies that way. With no current card, the first one. */
export function nextCard(rects: Rect[], from: string | null, dir: Dir): string | null {
  const here = rects.find((r) => r.id === from);
  if (!here) return [...rects].sort((a, b) => a.top - b.top || a.left - b.left)[0]?.id ?? null;
  const c = centre(here);
  const SLACK = 8; // masonry edges don't line up exactly
  let best: { id: string; score: number } | null = null;
  for (const r of rects) {
    if (r.id === here.id) continue;
    // along: the gap between the facing edges (the card must be wholly that way); across: how far off to the side
    const gap = dir === 'left' ? here.left - r.right : dir === 'right' ? r.left - here.right : dir === 'up' ? here.top - r.bottom : r.top - here.bottom;
    if (gap < -SLACK) continue;
    const p = centre(r);
    const across = dir === 'left' || dir === 'right' ? Math.abs(p.y - c.y) : Math.abs(p.x - c.x);
    const score = Math.max(gap, 0) + 2 * across; // a card straight ahead beats a nearer one off to the side
    if (!best || score < best.score) best = { id: r.id, score };
  }
  return best?.id ?? null;
}
