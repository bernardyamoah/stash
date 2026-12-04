// A floating frame (stash.pen, Desktop, "Floating frames" F05–F08; design-pass/frames/FRAMES.md):
// one card in its own small always-on-top window, over whatever you're working in. Like the
// popover, this web view never opens the library (SQLite's web storage belongs to the main window):
// the main window sends the card (frames.ts) and acts on what's done here. The window is the
// shell's (frames.rs): borderless, transparent, with macOS's own shadow following the content.
// Drag to dock (stash.pen, Desktop, "Flow · Drag to dock" F11–F18; docs/drag-to-dock.md): carried into
// the main window's panel column, or by Dock and D, the frame flies into the panel's hero and closes.
import { Contrast, Lock, LockOpen, PanelRight, Pause, PictureInPicture2, Pin, Play, Volume2, VolumeX, X } from 'lucide-react-native';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Item } from '../db';
import { describeSource, logoColor, timeAgo } from '../sources';
import type { Colors } from '../theme';
import { type Dock, type DockState, type Edges, type Rect, dockState, docksOnThrow, edgesAt, isMedia, landing, ratioOf, resized, sample, snapRect, velocity, within } from './snap';
import { css, tokens } from './styles';
import { emitTo, invoke, listen, tauri, windowLabel } from './tauri';

export type FrameState = {
  item: Item; colors: Colors; lang: string | null;
  /** The board it was floated from, for ← → and the position chip. */
  board: string; pos: number; count: number;
  opacity: number; locked: boolean; pinned: boolean;
  rect: Rect;
  /** First state only: grow out of the card (rects inside the oversized grow window), or fade in. */
  grow?: { from: Rect; to: Rect }; fade?: boolean;
  /** A card being carried out of the main window (F03): where the pointer holds the frame. The main
   *  window shows the frame then, and the float badge rides the pointer. */
  carry?: { x: number; y: number };
  /** The frame it's for. Tauri's global listen hears events sent to every window, so each frame checks. */
  to: string;
};

/** `main`: the main window's content rect, when it's there to dock into (frames.rs). */
type Targets = { me: Rect; area: Rect; others: Rect[]; main: Rect | null };
type Drag = {
  id: number; sx: number; sy: number; t?: Targets; moved: boolean; x: number; y: number; hist: { x: number; y: number; t: number }[]; snap: Rect | null; raf: number;
  /** Pressed in the 8pt band at the edges: a resize, to `size`. */
  edges?: Edges; size?: Rect;
  /** The panel column it can dock into, the pointer in screen points, and where it stands against it. */
  dock?: Dock; px: number; py: number; ds: DockState;
};

const label = windowLabel;
const send = (event: string, payload: object = {}) => emitTo('main', event, { label, ...payload });
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
// spring-release (motion-spec: 0.45s, bounce 0.15) as stiffness and damping for a unit mass.
const K = ((2 * Math.PI) / 0.45) ** 2;
const C = (4 * Math.PI * (1 - 0.15)) / 0.45;
const OVERLAY = '#0D0D12A6';

const frameCss = String.raw`
html,body{background:transparent}
.fr-root{position:fixed;inset:0;-webkit-user-select:none;user-select:none}
.fr-wrap{position:absolute;inset:0}
.fr-wrap[data-text=true]{bottom:auto}
.fr{position:absolute;inset:0;border-radius:14px;overflow:hidden}
.fr-wrap[data-text=true] .fr{position:relative;inset:auto;overflow-y:auto;overscroll-behavior:contain}
.fr-line{position:absolute;inset:0;border-radius:14px;box-shadow:inset 0 0 0 1px var(--media-outline);pointer-events:none}
.fr-media{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.fr-shadow{position:absolute;inset:0;border-radius:14px;box-shadow:var(--float);opacity:0}
.fr-text{background:var(--sunken);padding:18px 20px 16px;display:flex;flex-direction:column;gap:12px;min-height:60px}
.fr-text p{margin:0;font:16px/24px var(--w400);letter-spacing:-.01em;white-space:pre-wrap;overflow-wrap:anywhere}
.fr-text .fr-quote{font:20px/28px 'SchibstedGrotesk-400Italic',system-ui,sans-serif;letter-spacing:-.3px}
.fr-text .fr-title{font:17px/23px var(--w450);letter-spacing:-.02em}
.fr-text .fr-sub{font:14px/20px var(--w400);color:var(--text-secondary);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.fr-code{margin:0;font:13px/20px 'JetBrainsMono-400',ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere}
.fr-meta{display:flex;align-items:center;gap:6px;font:12px/16px var(--w400);color:var(--text-secondary);min-width:0}
.fr-meta .strong{font-family:var(--w450)}
.fr-who{display:flex;align-items:center;gap:10px;min-width:0}
.fr-avatar{width:36px;height:36px;border-radius:18px;background:var(--border);object-fit:cover;flex:none}
.fr-inmedia{width:100%;border-radius:10px;display:block;box-shadow:0 0 0 1px var(--media-outline)}
.fr-bleed{margin:-18px -20px 0;width:calc(100% + 40px);aspect-ratio:16/9;object-fit:cover;display:block}
.fr-logo{width:36px;height:36px;border-radius:9px;background:var(--surface);display:grid;place-items:center}

/* Hover tools: in after the pointer rests 80ms (150ms), out in 120ms; never faded by the frame's opacity */
.fr-tools{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity 120ms ease}
.fr-tools[data-on=true]{opacity:1;transition-duration:150ms}
.fr-tools[data-on=true] button,.fr-tools[data-on=true] input{pointer-events:auto}
.fr-glass{background:${OVERLAY};-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px)}
.fr-btn{width:28px;height:28px;border-radius:8px;display:grid;place-items:center;position:relative;flex:none}
.fr-btn::before{content:'';position:absolute;inset:-2px}
.fr-close{position:absolute;top:8px;left:8px}
.fr-bar{position:absolute;top:8px;right:8px;height:28px;border-radius:8px;display:flex;align-items:center;max-width:calc(100% - 16px)}
.fr-bar .fr-btn{border-radius:8px}
.fr-bar .fr-btn[aria-pressed=true],.fr-bar .fr-btn[aria-expanded=true]{background:#FFFFFF26}
.fr-slider{display:flex;align-items:center;gap:6px;padding:0 6px 0 4px;color:#fff;font:12px/16px var(--w450);flex:none}
.fr-slider input{width:56px}
.fr-slider span{width:30px}
.fr-tools input[type=range]{-webkit-appearance:none;appearance:none;height:16px;background:none;margin:0}
.fr-tools input[type=range]::-webkit-slider-runnable-track{height:3px;border-radius:2px;background:linear-gradient(to right,#fff var(--p),#FFFFFF4D var(--p))}
.fr-tools input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:12px;height:12px;border-radius:6px;background:#fff;margin-top:-4.5px;box-shadow:0 1px 3px rgba(0,0,0,.3)}
.fr-vbar{position:absolute;left:8px;right:8px;bottom:8px;height:28px;border-radius:8px;display:flex;align-items:center;gap:6px;padding-right:8px;color:#fff;font:12px/16px var(--w450)}
.fr-vbar input{flex:1;min-width:0}
.fr-swap{display:grid;animation:swap 300ms var(--ease-out)}
.fr-lock{position:absolute;right:8px;bottom:8px;width:22px;height:22px;border-radius:6px;display:grid;place-items:center;opacity:.85;animation:fade 150ms ease;transition:opacity 150ms ease,background-color 150ms ease}
.fr-lock[data-live=true]{opacity:1;background:#FFFFFF40}
.fr-pos{position:absolute;right:8px;bottom:8px;height:24px;padding:0 8px;border-radius:7px;display:flex;align-items:center;gap:6px;color:#fff;font:12px/16px var(--w450);white-space:nowrap;opacity:0;transition:opacity 150ms ease;pointer-events:none}
.fr-pos[data-on=true]{opacity:1;transition:none}
.fr-badge{position:absolute;width:22px;height:22px;border-radius:11px;background:var(--ink);box-shadow:0 0 0 1.5px #FFFFFF;display:grid;place-items:center;pointer-events:none}
@media (prefers-reduced-transparency:reduce){.fr-glass{-webkit-backdrop-filter:none;backdrop-filter:none;background:#221E27}}
@media (prefers-reduced-motion:reduce){.fr-swap{animation:fade 150ms ease}}
`;

export function Frame() {
  const [s, setS] = useState<FrameState | null>(null);
  const [opacity, setOpacity] = useState(1);
  const [locked, setLocked] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [phase, setPhase] = useState<'grow' | 'place' | 'still'>('place');
  const [natural, setNatural] = useState<{ id: string; r: number } | null>(null);
  const [tools, setTools] = useState(false);
  const [awake, setAwake] = useState(false);
  // Woken by resting on the lock badge (frames.rs): only the badge takes the click, to unlock.
  const [badgeLive, setBadgeLive] = useState(false);
  const [slider, setSlider] = useState(false);
  const [chip, setChip] = useState<{ n: number; on: boolean } | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const shadow = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const sliderRef = useRef<HTMLDivElement>(null);
  const vid = useRef<HTMLVideoElement>(null);
  const placed = useRef(false);
  const stepping = useRef(false);
  const drag = useRef<Drag | null>(null);
  const spring = useRef(0);
  const docking = useRef(false);
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined);
  const chipTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const ctxPress = useRef<{ b: Element; t: number } | null>(null);
  const now = useRef({ s, opacity, locked, pinned });
  now.current = { s, opacity, locked, pinned };

  useEffect(() => {
    let off = () => {};
    let gone = false;
    // Listening before saying hello, so the answer can't arrive first.
    tauri?.event.listen<FrameState>('frame:state', ({ payload: next }) => {
      if (next.to !== label) return; // another frame's card: taking it made duplicates
      const prev = now.current.s;
      if (prev && prev.item.id !== next.item.id && stepping.current) showChip();
      stepping.current = false;
      if (!prev) setPhase(next.grow ? 'grow' : 'place');
      now.current.s = next;
      setS(next);
      setOpacity(next.opacity);
      setLocked(next.locked);
      setPinned(next.pinned);
    }).then((u) => { if (gone) u(); else { off = u; send('frame:hello'); } });
    // Control held over this locked frame, or the pointer resting on its badge (frames.rs): it takes
    // clicks until the pointer leaves.
    const offWake = listen<{ label: string; on: boolean; badge?: boolean }>('frame:wake', ({ label: to, on, badge }) => {
      if (to !== label) return;
      setAwake(on); setBadgeLive(on && !!badge); setTools(on && !badge); if (!on) setSlider(false);
    });
    // Let go outside the main window (F03): it settles with the pointer's speed, on screen, snapping if near.
    const offDrop = listen<{ label: string; v: { x: number; y: number } }>('frame:drop', ({ label: to, v }) => {
      if (to !== label) return;
      invoke<Targets | null>('snap_targets').then((t) => {
        if (!t) return;
        const r = within(landing(t.me, v, t.area, t.others) ?? t.me, t.area);
        if (r.x !== t.me.x || r.y !== t.me.y) settle(t.me, r, v);
      });
    });
    // The pointer coming and going (frames.rs): WebKit reports hover only in the key window, and a
    // frame over another app never is.
    const offHover = listen<{ label: string; on: boolean }>('frame:hover', ({ label: to, on }) => {
      if (to !== label || drag.current) return;
      clearTimeout(rest.current);
      if (on) rest.current = setTimeout(() => setTools(true), 80);
      else { setTools(false); setSlider(false); }
    });
    // The main window's answer at drag start: the panel column in its page, made screen points.
    // shortcut: asked once per drag, not refreshed while it's live; the main window can't move while a
    // frame is being dragged, so refresh only if that changes.
    const offCol = listen<{ label: string; col: Rect | null }>('dock:col', ({ label: to, col }) => {
      const d = drag.current;
      const win = d?.t?.main;
      if (to !== label || !d || !col || !win) return;
      d.dock = { win, col: { ...col, x: col.x + win.x, y: col.y + win.y } };
    });
    return () => { gone = true; off(); offWake(); offDrop(); offHover(); offCol(); };
  }, []);

  const item = s?.item ?? null;
  const media = !!item && isMedia(item);
  const ratio = item ? ratioOf(item) ?? (natural?.id === item.id ? natural.r : item.type === 'video' && item.file ? 16 / 9 : 1) : 1;

  // The window's height: media at its own shape, text at its content's height (up to 70% of the screen).
  const fit = (w: number) => (media ? Math.round(w * ratio) : Math.ceil(wrap.current?.offsetHeight ?? 0));

  // First state: grow out of the card, or appear in place (settled from the keyboard, a fade with reduced motion).
  useLayoutEffect(() => {
    if (!s || placed.current) return;
    placed.current = true;
    const el = wrap.current!;
    const w = s.grow?.to.w ?? s.rect.w;
    const h = fit(w);
    if (!s.grow) {
      invoke('frame_place', { w, h })
        // Carried out of the main window, it's the main window that shows it, while the pointer is out.
        .then(() => (s.carry ? send('frame:placed') : invoke('frame_visible', { label, on: true, focus: false })))
        .then(() => {
          setPhase('still');
          if (s.fade) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease' });
        });
      return;
    }
    const { from, to } = s.grow;
    const start = `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.w / w}, ${from.h / h})`;
    el.style.transformOrigin = '0 0';
    el.style.transform = start;
    invoke('frame_visible', { label, on: true, focus: false }).then(() => {
      el.style.transform = '';
      shadow.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: 150, easing: 'ease-out', fill: 'forwards' });
      el.animate([{ transform: start }, { transform: 'none' }], { duration: 350, easing: 'cubic-bezier(0.77, 0, 0.175, 1)' }).onfinish = () => {
        // Hand over from the oversized window to the frame's own, then lay the frame out to fill it.
        let done = false;
        const settle = () => { if (done) return; done = true; removeEventListener('resize', settle); flushSync(() => setPhase('still')); };
        addEventListener('resize', settle);
        invoke('frame_place', { x: s.rect.x, y: s.rect.y, w, h }).then(() => setTimeout(settle, 120));
      };
    });
  }, [s]);

  // After the first placement: a new card (← →) keeps the width and takes its own height; text
  // refits as its width changes; media whose size wasn't known refits once it loads.
  const refit = () => {
    if (!wrap.current || phase !== 'still') return;
    const h = fit(innerWidth);
    if (Math.abs(h - innerHeight) > 1) invoke('frame_place', { w: innerWidth, h });
  };
  useLayoutEffect(refit, [item?.id, natural, phase]);
  useEffect(() => {
    if (media || phase !== 'still' || !wrap.current) return;
    const ro = new ResizeObserver(() => refit());
    ro.observe(wrap.current);
    // Dragging the bottom edge of a text frame: it settles back to its content once you let go.
    let t: ReturnType<typeof setTimeout>;
    const resized = () => { clearTimeout(t); t = setTimeout(refit, 200); };
    addEventListener('resize', resized);
    return () => { ro.disconnect(); removeEventListener('resize', resized); clearTimeout(t); };
  }, [media, phase]);

  function showChip() {
    clearTimeout(chipTimer.current);
    setChip((c) => ({ n: (c?.n ?? 0) + 1, on: true }));
    chipTimer.current = setTimeout(() => setChip((c) => c && { ...c, on: false }), 1200);
  }

  const setOp = (v: number) => { setOpacity(v); send('frame:set', { opacity: v }); };
  const lock = (on: boolean) => {
    setLocked(on);
    invoke('frame_flags', { label, locked: on, pinned: now.current.pinned });
    send('frame:set', { locked: on });
    if (on) { setTools(false); setSlider(false); setAwake(false); }
  };
  const pin = (on: boolean) => {
    setPinned(on);
    invoke('frame_flags', { label, locked: now.current.locked, pinned: on });
    send('frame:set', { pinned: on });
  };
  const open = () => send('frame:open');
  const close = () => {
    setTools(false);
    const done = () => invoke('close_frame', { label });
    if (reduced()) return done();
    wrap.current!.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(0.96)' }], { duration: 180, easing: EASE_OUT, fill: 'forwards' }).onfinish = done;
  };

  // The opacity slider opens out of its icon: the bar's edge and the icon slide left together while
  // the slider is uncovered behind the icon (clip-path, t-pop).
  useLayoutEffect(() => {
    if (!slider || reduced() || !bar.current || !sliderRef.current) return;
    const d = sliderRef.current.offsetWidth;
    const t = { duration: 180, easing: EASE_OUT };
    bar.current.animate([{ clipPath: `inset(0 0 0 ${d}px round 8px)` }, { clipPath: 'inset(0 0 0 0 round 8px)' }], t);
    (bar.current.firstElementChild as HTMLElement).animate([{ transform: `translateX(${d}px)` }, { transform: 'none' }], t);
    sliderRef.current.animate([{ clipPath: 'inset(0 0 0 100%)' }, { clipPath: 'inset(0 0 0 0)' }], t);
  }, [slider]);

  // ── Video: plays muted on a loop as a moving reference; paused while hidden ──
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(true);
  const [clock, setClock] = useState({ cur: 0, dur: 0 });
  const play = (on: boolean) => { const v = vid.current; if (!v) return; setPlaying(on); if (on) v.play().catch(() => {}); else v.pause(); };
  useEffect(() => {
    const vis = () => { const v = vid.current; if (!v) return; if (document.hidden) v.pause(); else if (playing) v.play().catch(() => {}); };
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, [playing]);

  // ── Keys in a focused frame. Esc does nothing, so a reflex Esc never closes your reference. ──
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const it = now.current.s?.item;
      if (!it) return;
      if (e.metaKey && e.key.toLowerCase() === 'c') { e.preventDefault(); copy(it); return; }
      // Control may still be down from waking a locked frame: L unlocks it all the same.
      if (e.metaKey || e.altKey || (e.ctrlKey && e.key.toLowerCase() !== 'l')) return;
      if (e.target instanceof HTMLInputElement && e.key.startsWith('Arrow')) return; // the slider's own keys
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); stepping.current = true; send('frame:step', { dir: e.key === 'ArrowLeft' ? -1 : 1 }); }
      else if (/^[0-9]$/.test(e.key)) setOp(e.key === '0' ? 1 : Number(e.key) / 10);
      else if (e.key.toLowerCase() === 'l') lock(!now.current.locked);
      else if (e.key === ' ') { e.preventDefault(); play(!playing); }
      else if (e.key === 'Enter') open();
      else if (e.key.toLowerCase() === 'd') dock('key');
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  // ── Moving: a custom drag, so the snap preview and the throw have the pointer's stream. Resizing
  // from the edges is custom too, so Shift can free media's shape (FRAMES.md) ──
  // Text frames resize from the sides only: their height is their text's.
  const edgeOf = (x: number, y: number) => {
    const e = edgesAt(x, y, innerWidth, innerHeight);
    return !e || media ? e : e.l || e.r ? { ...e, t: false, b: false } : null;
  };
  const cursorOf = (e: Edges | null) =>
    !e ? '' : (e.l && e.t) || (e.r && e.b) ? 'nwse-resize' : (e.r && e.t) || (e.l && e.b) ? 'nesw-resize' : e.l || e.r ? 'ew-resize' : 'ns-resize';
  const sizeTo = (z: Rect) => invoke('frame_place', { x: z.x, y: z.y, w: z.w, h: media ? z.h : Math.ceil(wrap.current?.offsetHeight ?? z.h) });
  const down = (e: React.PointerEvent) => {
    if (e.button !== 0 || phase !== 'still' || docking.current || (e.target as Element).closest('button,input')) return;
    cancelAnimationFrame(spring.current);
    e.currentTarget.setPointerCapture(e.pointerId);
    const d: Drag = { id: e.pointerId, sx: e.screenX, sy: e.screenY, moved: false, x: 0, y: 0, hist: [], snap: null, raf: 0, edges: edgeOf(e.clientX, e.clientY) ?? undefined, px: e.screenX, py: e.screenY, ds: 'off' };
    drag.current = d;
    invoke<Targets | null>('snap_targets').then((t) => {
      if (drag.current !== d || !t) return;
      d.t = t;
      if (t.main && !d.edges && !docking.current) send('dock:ask');
    });
  };
  // shortcut: the cursor badge's float-to-dock icon swap (F12) and the tilt are left out, since an
  // ordinary frame drag has no badge and frames don't tilt; add them if frames ever get either.
  const preview = (d: Drag) => {
    if (d.dock) {
      const st = dockState(d.ds, { x: d.px, y: d.py }, d.dock);
      if (st !== d.ds) { d.ds = st; send('dock:state', { state: st }); }
    }
    // While the zone shows, the screen-edge preview stays away: cobalt in one place only.
    if (d.ds !== 'off') {
      if (d.snap) { emitTo('snap', 'snap:on', { on: false, color: s!.colors.accent }); invoke('snap_preview', { rect: null }); d.snap = null; }
      return;
    }
    const r = snapRect({ x: d.x, y: d.y, w: d.t!.me.w, h: d.t!.me.h }, d.t!.area, d.t!.others);
    if (JSON.stringify(r) === JSON.stringify(d.snap)) return;
    if (r) invoke('snap_preview', { rect: r });
    if (!r !== !d.snap) emitTo('snap', 'snap:on', { on: !!r, color: s!.colors.accent });
    d.snap = r;
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) {
      (e.currentTarget as HTMLElement).style.cursor = phase === 'still' ? cursorOf(edgeOf(e.clientX, e.clientY)) : '';
      // Hover tools: once the pointer has rested 80ms.
      if (!tools && phase === 'still') { clearTimeout(rest.current); rest.current = setTimeout(() => setTools(true), 80); }
      return;
    }
    // Full screen, the window can miss the pointerup of a release over the dock zone: no button
    // held means the drag is over, so end it the normal way (docks if armed, clears the preview).
    if (e.buttons === 0 && e.pointerId === d.id) {
      const el = e.currentTarget as HTMLElement;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      return up(e);
    }
    if (e.pointerId !== d.id || !d.t) return;
    const dx = e.screenX - d.sx;
    const dy = e.screenY - d.sy;
    if (!d.moved && Math.hypot(dx, dy) < 3) return;
    if (!d.moved) { d.moved = true; clearTimeout(rest.current); setTools(false); setSlider(false); }
    if (d.edges) {
      // Follows the pointer 1:1. Media keeps its shape unless Shift is down.
      d.size = resized(d.t.me, d.edges, dx, dy, media && !e.shiftKey ? ratio : null, { w: d.t.area.w * 0.8, h: d.t.area.h * 0.8 });
      if (!d.raf) d.raf = requestAnimationFrame(() => { d.raf = 0; sizeTo(d.size!); });
      return;
    }
    d.x = d.t.me.x + dx;
    d.y = d.t.me.y + dy;
    [d.px, d.py] = [e.screenX, e.screenY];
    sample(d.hist, e.screenX, e.screenY, performance.now());
    // One move per frame, following the pointer 1:1.
    if (!d.raf) d.raf = requestAnimationFrame(() => { d.raf = 0; invoke('frame_place', { x: d.x, y: d.y }); preview(d); });
  };
  const up = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    drag.current = null;
    if (!d.moved || !d.t) return;
    cancelAnimationFrame(d.raf);
    if (d.size) return void sizeTo(d.size);
    const v = velocity(d.hist, performance.now());
    const r = { x: d.x, y: d.y, w: d.t.me.w, h: d.t.me.h };
    if (d.snap) emitTo('snap', 'snap:on', { on: false, color: s!.colors.accent });
    invoke('snap_preview', { rect: null });
    invoke('frame_place', { x: r.x, y: r.y });
    // Armed, or a throw from the approach band that carries into the column: it docks (F13). The
    // state is read again at the last pointer position, which the last rAF may not have seen.
    if (d.dock) d.ds = dockState(d.ds, { x: d.px, y: d.py }, d.dock);
    if (d.dock && (d.ds === 'armed' || (d.ds === 'near' && docksOnThrow({ x: d.px, y: d.py }, v, d.dock)))) return dock('drag', v, { t: d.t, at: r });
    if (d.dock) send('dock:state', { state: 'off' }); // let go short (F14): the zone fades, whatever it last showed
    const to = landing(r, v, d.t.area, d.t.others);
    if (to && (Math.abs(to.x - r.x) > 0.5 || Math.abs(to.y - r.y) > 0.5)) settle(r, to, v);
  };
  /** Into the snap spot on spring-release, seeded with the throw; reduced motion settles over 150ms.
   *  Docking (`onDone`) springs the size too, to the panel's hero, and is held to 450ms. */
  const settle = (from: Rect, to: Rect, v: { x: number; y: number }, onDone?: () => void) => {
    const calm = reduced();
    const sized = !!onDone && (from.w !== to.w || from.h !== to.h);
    let [x, y, vx, vy] = [from.x, from.y, v.x, v.y];
    let [w, h, vw, vh] = [from.w, from.h, 0, 0];
    const t0 = performance.now();
    let last = t0;
    const step = (t: number) => {
      const dt = Math.min(0.032, (t - last) / 1000);
      last = t;
      let done: boolean;
      if (calm) {
        const k = Math.min(1, (t - t0) / 150);
        const e = 1 - (1 - k) ** 3;
        [x, y] = [from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e];
        done = k >= 1;
      } else {
        vx += (-K * (x - to.x) - C * vx) * dt;
        vy += (-K * (y - to.y) - C * vy) * dt;
        x += vx * dt;
        y += vy * dt;
        if (sized) {
          vw += (-K * (w - to.w) - C * vw) * dt;
          vh += (-K * (h - to.h) - C * vh) * dt;
          w += vw * dt;
          h += vh * dt;
        }
        done = Math.abs(x - to.x) < 0.5 && Math.abs(y - to.y) < 0.5 && Math.abs(vx) < 20 && Math.abs(vy) < 20
          && (!sized || (Math.abs(w - to.w) < 0.5 && Math.abs(h - to.h) < 0.5)) || (!!onDone && t - t0 >= 450);
      }
      const at = done ? to : { x, y, w, h };
      invoke('frame_place', sized ? { x: at.x, y: at.y, w: Math.max(1, at.w), h: Math.max(1, at.h) } : { x: at.x, y: at.y });
      if (!done) spring.current = requestAnimationFrame(step);
      else onDone?.();
    };
    spring.current = requestAnimationFrame(step);
  };

  /** Into the main window's panel (F13): by drag it flies on spring-release from where it was let go
   *  (`by.at`; `by.t` is the drag's start); by Dock on t-morph while the panel slides in; by D it just
   *  goes. Text cards and reduced motion fade out over 150ms instead of flying. */
  const dock = (how: 'drag' | 'click' | 'key', v = { x: 0, y: 0 }, by?: { t: Targets; at: Rect }) => {
    if (docking.current) return;
    docking.current = true;
    cancelAnimationFrame(spring.current);
    setTools(false);
    setSlider(false);
    if (how === 'key') return send('frame:dock', { how });
    // No answer within 1s (the main window couldn't show the card): the frame stays and can dock again.
    const late = setTimeout(() => { off(); docking.current = false; }, 1000);
    const off = listen<{ label: string; rect: Rect; text: boolean }>('frame:dock-to', ({ label: to, rect, text }) => {
      if (to !== label) return;
      clearTimeout(late);
      off();
      const landed = () => send('frame:docked');
      if (text || reduced()) {
        wrap.current!.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: 'ease', fill: 'forwards' }).onfinish = landed;
        return;
      }
      // By button the main window was just brought forward: ask where it is now.
      (by ? Promise.resolve(by.t) : invoke<Targets | null>('snap_targets')).then((t) => {
        if (!t?.main) return landed();
        const target = { x: t.main.x + rect.x, y: t.main.y + rect.y, w: rect.w, h: rect.h };
        if (by) settle(by.at, target, v, landed);
        else fly(t.me, target, landed);
      });
    });
    send('frame:dock', { how, from: by?.t.me });
  };
  /** t-morph (350ms, ease-in-out) from one rect to another, moving and sizing the window together. */
  const fly = (from: Rect, to: Rect, onDone: () => void) => {
    cancelAnimationFrame(spring.current);
    // The easing is the browser's own: an animation with nothing to draw reports its eased progress.
    const a = document.createElement('i').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, easing: 'cubic-bezier(0.77, 0, 0.175, 1)', fill: 'forwards' });
    const step = () => {
      const k = Number(a.effect?.getComputedTiming().progress ?? 1);
      const l = (f: number, t: number) => f + (t - f) * k;
      invoke('frame_place', { x: l(from.x, to.x), y: l(from.y, to.y), w: l(from.w, to.w), h: l(from.h, to.h) });
      if (a.playState === 'finished') onDone();
      else spring.current = requestAnimationFrame(step);
    };
    spring.current = requestAnimationFrame(step);
  };

  if (!s || !item) return null;
  const c = s.colors;
  const showTools = (tools || slider) && phase === 'still' && (!locked || (awake && !badgeLive));
  const icon = (I: typeof X) => <I size={14} color="#FFFFFF" strokeWidth={2} />;
  const pct = Math.round(opacity * 100);
  const wrapStyle: React.CSSProperties = phase === 'grow' && s.grow
    ? { left: s.grow.to.x, top: s.grow.to.y, width: s.grow.to.w, height: media ? Math.round(s.grow.to.w * ratio) : undefined, right: 'auto', bottom: media ? 'auto' : undefined }
    : {};
  const video = item.type === 'video' && item.file;

  return (
    <>
      <style>{tokens(c) + css + frameCss + `:root{--fr-h:${Math.round(screen.availHeight * 0.7)}px}`}</style>
      <div className="fr-root" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onPointerLeave={() => { clearTimeout(rest.current); if (!drag.current) { setTools(false); setSlider(false); } }}
        onDoubleClick={(e) => { if (!(e.target as Element).closest('button,input')) open(); }}
        // A locked frame wakes while Control is held, and a Control-click is a right-click: it still
        // presses the tool it lands on (the lock, to unlock), and never opens the page's own menu.
        onContextMenu={(e) => {
          e.preventDefault();
          const b = (e.target as Element).closest('button');
          if (b) { ctxPress.current = { b, t: performance.now() }; b.click(); }
        }}
        // If WebKit follows the Control-click with a click of its own, one press is still one click.
        onClickCapture={(e) => {
          const p = ctxPress.current;
          if (p && e.nativeEvent.isTrusted && p.b.contains(e.target as Node) && performance.now() - p.t < 600) { e.stopPropagation(); ctxPress.current = null; }
        }}>
        <div ref={wrap} className="fr-wrap" data-text={!media} style={wrapStyle}>
          {phase === 'grow' ? <div ref={shadow} className="fr-shadow" /> : null}
          <div className="fr" style={{ opacity, maxHeight: media ? undefined : 'var(--fr-h)' }}>
            {video ? (
              <video ref={vid} className="fr-media" src={item.file!} poster={item.media ?? undefined} muted={muted} loop autoPlay playsInline
                onLoadedMetadata={(e) => { const v = e.currentTarget; if (v.videoWidth) setNatural({ id: item.id, r: v.videoHeight / v.videoWidth }); }}
                onTimeUpdate={(e) => setClock({ cur: e.currentTarget.currentTime, dur: e.currentTarget.duration || 0 })} />
            ) : media ? (
              <img className="fr-media" src={item.media!} alt={item.title ?? ''} draggable={false}
                onLoad={(e) => { const i = e.currentTarget; if (i.naturalWidth) setNatural({ id: item.id, r: i.naturalHeight / i.naturalWidth }); }} />
            ) : <TextCard item={item} c={c} lang={s.lang} />}
          </div>
          <span className="fr-line" style={{ opacity }} />

          <div className="fr-tools" data-on={showTools}>
            {slider ? null : <button className="fr-btn fr-glass fr-close press" aria-label="Close" onClick={close}>{icon(X)}</button>}
            <div ref={bar} className="fr-bar fr-glass">
              <button className="fr-btn" aria-label="Opacity" aria-expanded={slider} onClick={() => setSlider(!slider)}>{icon(Contrast)}</button>
              {slider ? (
                <div ref={sliderRef} className="fr-slider">
                  <input type="range" min={10} max={100} value={pct} aria-label="Opacity" style={{ '--p': `${((pct - 10) / 90) * 100}%` } as React.CSSProperties}
                    onChange={(e) => setOp(Number(e.target.value) / 100)} />
                  <span className="tnum">{pct}%</span>
                </div>
              ) : null}
              <button className="fr-btn" aria-label="Click-through" aria-pressed={locked} onClick={() => lock(!locked)}>
                <span key={locked ? 'on' : 'off'} className="fr-swap">{icon(locked ? Lock : LockOpen)}</span>
              </button>
              <button className="fr-btn" aria-label="Keep on this desktop" aria-pressed={pinned} onClick={() => pin(!pinned)}>{icon(Pin)}</button>
              <button className="fr-btn" aria-label="Dock" title="Dock  D" onClick={() => dock('click')}>{icon(PanelRight)}</button>
            </div>
            {video ? (
              <div className="fr-vbar fr-glass">
                <button className="fr-btn" aria-label={playing ? 'Pause' : 'Play'} onClick={() => play(!playing)}>{icon(playing ? Pause : Play)}</button>
                <input type="range" min={0} max={clock.dur || 1} step={0.01} value={clock.cur} aria-label="Position"
                  style={{ '--p': `${clock.dur ? (clock.cur / clock.dur) * 100 : 0}%` } as React.CSSProperties}
                  onChange={(e) => { if (vid.current) vid.current.currentTime = Number(e.target.value); }} />
                <span className="tnum">{Math.floor(clock.cur / 60)}:{String(Math.floor(clock.cur % 60)).padStart(2, '0')}</span>
                <button className="fr-btn" aria-label={muted ? 'Unmute' : 'Mute'} onClick={() => { setMuted(!muted); if (vid.current) vid.current.muted = !muted; }}>{icon(muted ? VolumeX : Volume2)}</button>
              </div>
            ) : null}
          </div>

          {locked && (!awake || badgeLive) && phase === 'still' && !chip?.on ? (
            <button className="fr-lock fr-glass press" data-live={badgeLive} aria-label="Turn off click-through"
              onClick={() => { lock(false); setBadgeLive(false); setTools(true); }}>
              <Lock size={12} color="#FFFFFF" strokeWidth={2} />
            </button>
          ) : null}
          {s.carry ? (
            <span className="fr-badge" style={{ left: s.carry.x + 8, top: s.carry.y + 10 }}><PictureInPicture2 size={12} color={c.onInk} strokeWidth={2} /></span>
          ) : null}
          {chip ? (
            <span key={chip.n} className="fr-pos fr-glass" data-on={chip.on}>
              <span>{s.board}</span><span className="tnum" style={{ color: '#FFFFFFA6' }}>{s.pos} of {s.count}</span>
            </span>
          ) : null}
        </div>
      </div>
    </>
  );
}

/** Text cards sit on `sunken` like their grid cards, with the meta line at the foot (F06). */
function TextCard({ item, c, lang }: { item: Item; c: Colors; lang: string | null }) {
  const text = item.text?.trim() ?? '';
  const title = item.title || text.split('\n')[0] || item.url?.replace(/^https?:\/\/(www\.)?/, '') || '';
  const meta = <Meta item={item} c={c} extra={item.type === 'article' && item.readMin ? `${item.readMin} min read` : null} />;
  switch (item.type) {
    case 'post':
      return <div className="fr-text">
        <div className="fr-who">
          {item.icon ? <img className="fr-avatar" src={item.icon} alt="" /> : null}
          <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <span className="strong ellipsis" style={{ fontSize: 15, lineHeight: '20px' }}>{item.author}</span>
            {item.handle ? <span className="label ellipsis">{item.handle}</span> : null}
          </span>
        </div>
        {text ? <p>{text}</p> : null}
        {item.media ? <img className="fr-inmedia" src={item.media} alt="" /> : null}
        {meta}
      </div>;
    case 'quote':
      return <div className="fr-text"><p className="fr-quote">{/^["“]/.test(text) ? text : `“${text}”`}</p>{meta}</div>;
    case 'note':
      return <div className="fr-text" style={{ background: c.accentSoft }}><p>{text}</p>{meta}</div>;
    case 'code':
      return <div className="fr-text"><span className="label">{lang}</span><pre className="fr-code">{text}</pre>{meta}</div>;
    case 'colour':
      return <div className="fr-text"><span style={{ height: 120, borderRadius: 10, background: text, boxShadow: `inset 0 0 0 1px ${c.mediaOutline}` }} /><span className="mono">{text}</span>{meta}</div>;
    case 'article':
      return <div className="fr-text">
        {item.media ? <img className="fr-bleed" src={item.media} alt="" /> : null}
        <span className="fr-title">{title}</span>
        {text ? <span className="fr-sub">{text}</span> : null}
        {meta}
      </div>;
    default:
      return <div className="fr-text">
        {item.media ? <img className="fr-bleed" src={item.media} alt="" style={{ aspectRatio: 'auto', maxHeight: 220 }} />
          : <span className="fr-logo"><Mark item={item} c={c} size={20} /></span>}
        <span className="fr-title">{title}</span>
        {meta}
      </div>;
  }
}

function Meta({ item, c, extra }: { item: Item; c: Colors; extra: string | null }) {
  return (
    <div className="fr-meta">
      <Mark item={item} c={c} size={12} />
      <span className="strong ellipsis">{describeSource(item.source, item.type).label}</span>
      <span style={{ color: c.textTertiary }}>·</span>
      <span style={{ flex: 'none' }}>{extra ?? timeAgo(item.created)}</span>
    </div>
  );
}

/** The app's logo, else the site's favicon, else the 6px dot (as SourceMark in Card.tsx). */
function Mark({ item, c, size }: { item: Item; c: Colors; size: number }) {
  const s = describeSource(item.source, item.type);
  const [broken, setBroken] = useState(false);
  if (s.logo) return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden style={{ flex: 'none' }}><path d={s.logo.path} fill={logoColor(s.logo.hex, c)} /></svg>;
  if (item.icon && !broken) return <img src={item.icon} width={size} height={size} alt="" style={{ borderRadius: 3, flex: 'none' }} onError={() => setBroken(true)} />;
  return <span style={{ width: 6, height: 6, borderRadius: 3, background: s.dot(c), flex: 'none' }} />;
}

/** ⌘C: the text or code itself, the link, or the image (as PNG, the one image type the clipboard takes). */
function copy(item: Item) {
  const textual = ['quote', 'note', 'code', 'colour', 'post'].includes(item.type);
  if (isMedia(item) && item.type !== 'video' && item.media) {
    const png = new Promise<Blob>((ok, fail) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const cv = Object.assign(document.createElement('canvas'), { width: img.naturalWidth, height: img.naturalHeight });
        cv.getContext('2d')!.drawImage(img, 0, 0);
        cv.toBlob((b) => (b ? ok(b) : fail(new Error('no image'))), 'image/png');
      };
      img.onerror = fail;
      img.src = item.media!;
    });
    navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]).catch(() => {});
    return;
  }
  const text = textual ? item.text : item.url ?? item.text;
  if (text) navigator.clipboard.writeText(text).catch(() => {});
}

/** The snap preview's own window (frames.rs): where the dragged frame will land, the one cobalt on screen. */
export function SnapPreview() {
  const [s, setS] = useState({ on: false, color: '#2B3FFF' });
  useEffect(() => listen<{ on: boolean; color: string }>('snap:on', setS), []);
  return (
    <>
      <style>{'html,body{margin:0;background:transparent;overflow:hidden}'}</style>
      <div style={{ position: 'fixed', inset: 0, borderRadius: 14, background: `${s.color}14`, boxShadow: `inset 0 0 0 1.5px ${s.color}`, opacity: s.on ? 1 : 0, transition: 'opacity 120ms ease' }} />
    </>
  );
}
