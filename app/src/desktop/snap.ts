// Floating frames' sizes and snapping (design-pass/frames/FRAMES.md, "The frame" and "Moving and
// resizing"), shared by the frame page and the main window. Pure, so scripts/check-frames.mjs runs it.

/** Screen points, top-left origin. */
export type Rect = { x: number; y: number; w: number; h: number };
type Sized = { type: string; media: string | null; file: string | null; w: number | null; h: number | null };

/** Image and video frames show the media at its own shape; every other card is a text frame. */
export const isMedia = (i: Sized) => (i.type === 'image' || i.type === 'design' || i.type === 'video') && !!(i.media || i.file);

/** Height over width, when the card knows its size. */
export const ratioOf = (i: Pick<Sized, 'w' | 'h'>) => (i.w && i.h ? Math.min(3, Math.max(0.25, i.h / i.w)) : null);

/** Portrait media opens 280 wide, landscape media 360, text 320. */
export function defaultWidth(i: Sized) {
  if (!isMedia(i)) return 320;
  const r = ratioOf(i);
  return r !== null && r < 1 ? 360 : 280;
}

const INSET = 16; // a snapped frame sits 16pt in from the screen's edge, or 16pt off its neighbour
const NEAR = 24; // and snaps once it's within 24pt of that line

/** Where a frame at `r` snaps: the edges of the display's visible area (already below the menu bar),
 *  inset 16pt, and the edges of the other frames beside it. Null when nothing is near. */
export function snapRect(r: Rect, area: Rect, others: Rect[]): Rect | null {
  const xs = [area.x + INSET, area.x + area.w - INSET - r.w];
  const ys = [area.y + INSET, area.y + area.h - INSET - r.h];
  for (const o of others) {
    // Side by side when they share some height (then tops or bottoms line up); stacked when they
    // share some width (then left or right edges line up).
    if (r.y < o.y + o.h + NEAR && o.y < r.y + r.h + NEAR) { xs.push(o.x + o.w + INSET, o.x - INSET - r.w); ys.push(o.y, o.y + o.h - r.h); }
    if (r.x < o.x + o.w + NEAR && o.x < r.x + r.w + NEAR) { ys.push(o.y + o.h + INSET, o.y - INSET - r.h); xs.push(o.x, o.x + o.w - r.w); }
  }
  const nearest = (v: number, lines: number[]) =>
    lines.reduce<number | null>((best, n) => (Math.abs(n - v) < NEAR && (best === null || Math.abs(n - v) < Math.abs(best - v)) ? n : best), null);
  const x = nearest(r.x, xs);
  const y = nearest(r.y, ys);
  return x === null && y === null ? null : { ...r, x: x ?? r.x, y: y ?? r.y };
}

/** Apple's projection: how far a throw at `v` pt/s carries under normal deceleration. */
export const project = (v: number) => ((v / 1000) * 0.998) / (1 - 0.998);

const THROW = 400; // pt/s

/** Where a released frame comes to rest, or null to stay put. A slow release snaps if it's near. A
 *  throw is projected and kept on screen first, so it picks the nearest edge in its direction. */
export function landing(r: Rect, v: { x: number; y: number }, area: Rect, others: Rect[]): Rect | null {
  if (Math.hypot(v.x, v.y) < THROW) return snapRect(r, area, others);
  const keep = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), Math.max(lo, hi));
  const p = {
    ...r,
    x: keep(r.x + project(v.x), area.x + INSET, area.x + area.w - INSET - r.w),
    y: keep(r.y + project(v.y), area.y + INSET, area.y + area.h - INSET - r.h),
  };
  return snapRect(p, area, others) ?? p;
}
