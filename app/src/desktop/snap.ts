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

/** Which remembered width a card uses: a board's tall media, wide media and text frames each keep their own,
 *  so a width set on a text frame never opens a portrait video taller than the screen. */
export type Shape = 'tall' | 'wide' | 'text';
export const shapeOf = (i: Sized): Shape => (!isMedia(i) ? 'text' : (ratioOf(i) ?? 1) >= 1 ? 'tall' : 'wide');

/** A frame held to `maxH` tall (the shell caps a frame at 80% of the display). Media keeps its shape, so it narrows. */
export function fitTall(w: number, h: number, ratio: number | null, maxH: number) {
  if (h <= maxH) return { w, h };
  return { w: ratio ? Math.round(maxH / ratio) : w, h: Math.round(maxH) };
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
const keep = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), Math.max(lo, hi));
/** On the display, 16pt in from its edges. */
const inside = (r: Rect, area: Rect) => ({
  ...r, x: keep(r.x, area.x + INSET, area.x + area.w - INSET - r.w), y: keep(r.y, area.y + INSET, area.y + area.h - INSET - r.h),
});

/** Where a released frame comes to rest, or null to stay put. A slow release snaps if it's near. A
 *  throw is projected and kept on screen first, so it picks the nearest edge in its direction. */
export function landing(r: Rect, v: { x: number; y: number }, area: Rect, others: Rect[]): Rect | null {
  if (Math.hypot(v.x, v.y) < THROW) return snapRect(r, area, others);
  const p = inside({ ...r, x: r.x + project(v.x), y: r.y + project(v.y) }, area);
  return snapRect(p, area, others) ?? p;
}

/** `r`, brought back onto the display if it hangs off it (a card carried out of the window lands as a
 *  frame of another size). */
export const within = (r: Rect, area: Rect) =>
  r.x >= area.x && r.y >= area.y && r.x + r.w <= area.x + area.w && r.y + r.h <= area.y + area.h ? r : inside(r, area);

/** The edges of a w by h frame that a point at (x, y) is on: the invisible 8pt band they resize from. */
export type Edges = { l: boolean; r: boolean; t: boolean; b: boolean };
export function edgesAt(x: number, y: number, w: number, h: number): Edges | null {
  const e = { l: x < 8, r: x >= w - 8, t: y < 8, b: y >= h - 8 };
  return e.l || e.r || e.t || e.b ? e : null;
}

/** A frame resized from `edges` by the pointer's move (dx, dy), in screen points; the opposite edges
 *  stay put. Media holds its shape (`ratio`, height over width; null frees it, as Shift does). At
 *  least 160pt wide, at most `max` (80% of the display). */
export function resized(start: Rect, edges: Edges, dx: number, dy: number, ratio: number | null, max: { w: number; h: number }): Rect {
  let w = start.w + (edges.r ? dx : edges.l ? -dx : 0);
  let h = start.h + (edges.b ? dy : edges.t ? -dy : 0);
  if (ratio) {
    // A side edge (or a corner) leads with the width; the top or bottom alone leads with the height.
    w = keep(edges.l || edges.r ? w : h / ratio, 160, Math.min(max.w, max.h / ratio));
    h = w * ratio;
  } else {
    w = keep(w, 160, max.w);
    h = keep(h, 60, max.h);
  }
  w = Math.round(w);
  h = Math.round(h);
  return { x: edges.l ? start.x + start.w - w : start.x, y: edges.t ? start.y + start.h - h : start.y, w, h };
}

type Sample = { x: number; y: number; t: number };

/** Keeps a pointer's last 100ms of positions (at least two), for its speed at release. */
export function sample(hist: Sample[], x: number, y: number, t: number) {
  hist.push({ x, y, t });
  while (hist.length > 2 && t - hist[0].t > 100) hist.shift();
}

/** The pointer's speed at release in pt/s, or still if it rested 80ms before letting go. */
export function velocity(hist: Sample[], now: number) {
  const first = hist[0];
  const last = hist[hist.length - 1];
  const dt = first && last && last.t > first.t ? (last.t - first.t) / 1000 : 0;
  return dt && now - last.t < 80 ? { x: (last.x - first.x) / dt, y: (last.y - first.y) / dt } : { x: 0, y: 0 };
}

/** Where the pointer holds a frame carried out of the main window (F03): the spot the card was held
 *  at (`grab`, fractions of the card) on a frame of w by h. */
export const held = (grab: { x: number; y: number }, w: number, h: number) => ({
  x: Math.round(Math.min(1, Math.max(0, grab.x)) * w),
  y: Math.round(Math.min(1, Math.max(0, grab.y)) * h),
});

// ── Drag to dock (stash.pen, Desktop, "Flow · Drag to dock" F11–F18; docs/drag-to-dock.md) ──

/** The main window's content rect (`win`) and the detail panel's column in it (`col`), screen points. */
export type Dock = { col: Rect; win: Rect };
export type DockState = 'off' | 'near' | 'armed';

/** The column is offered only with room for the 440pt panel beside a 320pt grid. */
export const roomFor = (contentW: number) => contentW >= 760;

const BAND = 96; // the approach band, either side of the window's right edge

/** Where a carried frame's pointer `p` stands against the dock column. Armed once 24pt inside the
 *  window's right edge and over the column; it holds until 8pt back out past the edge or 24pt left of
 *  the column (hysteresis, so it doesn't flicker on the line). Further left, over the grid, is off. */
export function dockState(prev: DockState, p: { x: number; y: number }, d: Dock): DockState {
  const right = d.win.x + d.win.w;
  const { col } = d;
  const pad = prev === 'armed' ? 24 : 0;
  const inCol = p.y >= col.y - pad && p.y <= col.y + col.h + pad;
  if (prev === 'armed' ? inCol && p.x <= right + 8 && p.x >= col.x - 24 : inCol && p.x <= right - 24 && p.x >= col.x) return 'armed';
  if (Math.abs(p.x - right) <= BAND && p.y >= d.win.y - 24 && p.y <= d.win.y + d.win.h + 24) return 'near';
  return 'off';
}

/** A throw released in the approach band docks when its projection lands in the column, with the
 *  armed state's 24pt of give. One that carries on over the grid doesn't: it was thrown past. */
export function docksOnThrow(p: { x: number; y: number }, v: { x: number; y: number }, d: Dock) {
  const x = p.x + project(v.x);
  const y = p.y + project(v.y);
  return x >= d.col.x - 24 && x <= d.win.x + d.win.w - 24 && y >= d.col.y - 24 && y <= d.col.y + d.col.h + 24;
}

/** The panel pulled `dx` by its bar (F15): it follows leftward only, the veil thins over 96pt, and it
 *  lifts into a frame at 64pt. */
export const pull = (dx: number) => ({ x: Math.min(0, dx), veil: 1 - Math.min(1, Math.max(0, -dx) / 96), lift: dx <= -64 });
