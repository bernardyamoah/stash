// D01 grid: auto-fill masonry columns at least 240px wide, 16px gutters, 32px side margins, with
// Card.tsx inside. The list view is the same items as rows. Cards drag onto boards (D04).
import { useDraggable } from '@dnd-kit/core';
import { Check } from 'lucide-react-native';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { TYPE_LABEL } from '../classify';
import { type Item, updateItem } from '../db';
import { fill } from '../save';
import { describeSource, timeAgo } from '../sources';
import { useColors } from '../theme';
import { Card, SourceMark, isSorting } from '../ui/Card';
import { shown } from './data';

export type CardHandlers = {
  open: (item: Item) => void;
  toggle: (item: Item, range: boolean) => void;
  /** Something is selected or Select is on: a plain click toggles instead of opening. */
  selecting: boolean;
  menu: (item: Item, at: { x: number; y: number }) => void;
};

const MIN = 240;
const GUTTER = 16;
const MARGIN = 32;

const retry = (item: Item) => { updateItem(item.id, { status: 'processing' }); fill(item); };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r = (i: Item, fallback: number, lo = 0.4, hi = 2.4) => (i.w && i.h ? clamp(i.h / i.w, lo, hi) : fallback);

/** About how tall Card.tsx draws an item at width w (same ratios), so columns stay even. */
function estimate(i: Item, w: number) {
  if (i.status === 'processing') return 200;
  if (i.status === 'failed') return 120;
  const caption = 30;
  const media = i.media;
  switch (!media && (i.type === 'image' || i.type === 'design') ? 'link' : i.type) {
    case 'image': return w * r(i, 1) + caption;
    case 'video': return w * r(i, media ? 16 / 9 : 9 / 16) + caption + 38;
    case 'design': return 32 + w * 0.79 * r(i, 2.17, 1, 2.4) + caption + 20;
    case 'article': return (media ? w * r(i, 9 / 16, 0.4, 9 / 16) : 0) + caption + 60;
    case 'link': return (media ? w * r(i, 0.52, 0.3, 1.2) : 96) + caption + 38;
    case 'post': return 70 + Math.min(6, Math.ceil((i.text?.length ?? 0) / 34)) * 20 + (media ? w * 0.8 : 0) + caption;
    case 'code': return 60 + Math.min(10, (i.text ?? '').split('\n').length) * 18 + caption;
    default: return 28 + Math.min(8, Math.ceil((i.text?.length ?? 0) / 30)) * 22 + caption;
  }
}

// Removals and restores (motion-spec 3.6). A removed card leaves the layout at once while a copy of
// it fades out in place over 150ms; the cards around it close the gap on spring-layout (350ms, no
// bounce), moved by transform only (FLIP). Call beforeLayoutChange() just before the library changes.
const SPRING = 'linear(0, 0.075, 0.228, 0.391, 0.537, 0.657, 0.751, 0.822, 0.874, 0.912, 0.939, 0.958, 0.971, 0.98, 0.987, 0.991, 0.994, 0.996, 0.997, 0.998, 1)';
let before: { at: number; rects: Map<string, DOMRect> } | null = null;

export function beforeLayoutChange(gone: string[] = []) {
  const rects = new Map<string, DOMRect>();
  document.querySelectorAll<HTMLElement>('[data-card]').forEach((el) => {
    const r = el.getBoundingClientRect();
    rects.set(el.dataset.card!, r);
    const scroll = el.closest<HTMLElement>('.scroll');
    if (!gone.includes(el.dataset.card!) || !scroll) return;
    const s = scroll.getBoundingClientRect();
    const ghost = el.cloneNode(true) as HTMLElement;
    ghost.removeAttribute('data-card');
    Object.assign(ghost.style, { position: 'absolute', left: `${r.left - s.left}px`, top: `${r.top - s.top + scroll.scrollTop}px`, width: `${r.width}px`, pointerEvents: 'none' });
    scroll.append(ghost);
    ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: 'ease-out' }).onfinish = () => ghost.remove();
  });
  // Reduced motion: the fade stays, nothing moves.
  before = matchMedia('(prefers-reduced-motion: reduce)').matches ? null : { at: performance.now(), rects };
}

/** After the change renders, each card that moved starts from where it was. */
function useFlip(deps: unknown[]) {
  useLayoutEffect(() => {
    const b = before;
    if (!b || performance.now() - b.at > 500) return;
    before = null;
    document.querySelectorAll<HTMLElement>('[data-card]').forEach((el) => {
      const was = b.rects.get(el.dataset.card!);
      if (!was) return;
      const now = el.getBoundingClientRect();
      const dx = was.left - now.left;
      const dy = was.top - now.top;
      if (Math.abs(dx) + Math.abs(dy) >= 1) el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 350, easing: SPRING });
    });
  }, deps);
}

/** When a drag just ended, the click that ends it must not open the card. */
export const drag = { endedAt: 0 };

type Props = { items: Item[]; openId: string | null; selected: Set<string>; entering: Map<string, number>; handlers: CardHandlers };

/** One flat list of cards, each placed absolutely in its column. A card that changes column (a new
 *  width, a re-sort) moves instead of being rebuilt, so its image never reloads or flashes. When the
 *  sidebar slides, the panel's content box takes its final width on the first frame (styles.ts), so
 *  the columns change then, under the motion, and nothing re-flows after it. */
export function Masonry({ items, openId, selected, entering, handlers }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current!;
    // flushSync: the new columns paint in the frame the width changed, not one frame late.
    const last = { w: el.clientWidth };
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === last.w) return; // the grid only grew taller
      last.w = el.clientWidth;
      flushSync(() => setWidth(last.w));
    });
    ro.observe(el);
    setWidth(last.w);
    return () => ro.disconnect();
  }, []);
  const inner = Math.max(0, width - MARGIN * 2);
  const n = Math.max(1, Math.floor((inner + GUTTER) / (MIN + GUTTER)));
  const colW = Math.floor((inner - GUTTER * (n - 1)) / n);
  // Newest first, each card into the shortest column (by estimate, so a card's column never
  // depends on when its fonts or images arrived).
  // shortcut: renders every card; virtualise once a library passes a few thousand items.
  const cols = useMemo(() => {
    const h = Array<number>(n).fill(0);
    return items.map((item) => {
      const col = h.indexOf(Math.min(...h));
      h[col] += estimate(item, colW) + GUTTER;
      return col;
    });
  }, [items, n, colW]);
  // Stack each column from the cards' real heights: read them all, then write, so layout runs once.
  const place = useCallback(() => {
    const el = box.current;
    if (!el) return;
    const cards = Array.from(el.children) as HTMLElement[];
    const heights = cards.map((c) => c.offsetHeight);
    const tops = Array<number>(n).fill(0);
    cards.forEach((c, i) => {
      const col = Number(c.dataset.col);
      c.style.left = `${MARGIN + col * (colW + GUTTER)}px`;
      c.style.top = `${tops[col]}px`;
      tops[col] += heights[i] + GUTTER;
    });
    el.style.height = `${Math.max(0, Math.max(...tops) - GUTTER)}px`;
  }, [n, colW]);
  // Before paint, and before useFlip measures where each card landed.
  useLayoutEffect(place);
  // A card that changes height on its own (a font or an embed arriving) restacks its column.
  const placeRef = useRef(place);
  placeRef.current = place;
  const watch = useRef<{ ro: ResizeObserver; seen: WeakSet<Element> } | null>(null);
  useLayoutEffect(() => {
    const w = (watch.current ??= { ro: new ResizeObserver(() => placeRef.current()), seen: new WeakSet() });
    Array.from(box.current?.children ?? []).forEach((c) => { if (!w.seen.has(c)) { w.seen.add(c); w.ro.observe(c); } });
  });
  useEffect(() => () => { watch.current?.ro.disconnect(); watch.current = null; }, []);
  useFlip([cols]);
  return (
    <div ref={ref}>
      {width ? (
        <div className="cols" ref={box}>
          {items.map((item, i) => (
            <GridCard key={item.id} item={item} col={cols[i]} width={colW} open={item.id === openId} selected={selected.has(item.id)} enter={entering.get(item.id)} handlers={handlers} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

const GridCard = memo(function GridCard({ item, col, width, open, selected, enter, handlers }: {
  item: Item; col: number; width: number; open: boolean; selected: boolean; enter?: number; handlers: CardHandlers;
}) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: item.id, data: { item, width }, disabled: item.status !== 'ready' });
  const mods = useRef({ meta: false, shift: false });
  return (
    <div
      ref={setNodeRef}
      data-card={item.id}
      data-col={col}
      className={enter === undefined ? 'dcard' : 'dcard enter'}
      style={enter ? { width, animationDelay: `${enter}ms` } : { width }}
      data-ready={item.status === 'ready'}
      data-selected={selected}
      data-open={open}
      data-dragging={isDragging}
      {...listeners}
      onPointerDownCapture={(e) => { mods.current = { meta: e.metaKey, shift: e.shiftKey }; }}
      onContextMenu={(e) => { e.preventDefault(); handlers.menu(item, { x: e.clientX, y: e.clientY }); }}
    >
      <Card
        item={shown(item)}
        width={width}
        onRetry={retry}
        onPress={() => {
          if (Date.now() - drag.endedAt < 250) return;
          if (handlers.selecting || mods.current.meta || mods.current.shift) handlers.toggle(item, mods.current.shift);
          else handlers.open(item);
        }}
      />
      {selected ? <span className="check"><Check size={14} color="#FFFFFF" strokeWidth={2.25} /></span>
        : item.status === 'ready' ? (
          // The circle the check grows into: shown on hover and while selecting. Kept out of the drag.
          <button className="pick" aria-label="Select" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); handlers.toggle(item, e.shiftKey); }} />
        ) : null}
    </div>
  );
});

/** The card as it rides under the pointer (D04), and as it flies into a board. */
export function Lifted({ item, width }: { item: Item; width: number }) {
  return <div className="lift" style={{ width }}><Card item={shown(item)} width={width} onRetry={retry} /></div>;
}

export function ListView({ items, openId, selected, handlers }: Omit<Props, 'entering'>) {
  useFlip([items]);
  return (
    <div className="list" role="list">
      {items.map((item) => <ListRow key={item.id} item={item} open={item.id === openId} selected={selected.has(item.id)} handlers={handlers} />)}
    </div>
  );
}

const ListRow = memo(function ListRow({ item, open, selected, handlers }: { item: Item; open: boolean; selected: boolean; handlers: CardHandlers }) {
  const c = useColors();
  const v = shown(item);
  const s = describeSource(item.source, item.type);
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: item.id, data: { item, width: 260 }, disabled: item.status !== 'ready' });
  const title = item.title ?? item.seen ?? item.text?.split('\n')[0] ?? item.url?.replace(/^https?:\/\/(www\.)?/, '') ?? TYPE_LABEL[item.type];
  return (
    <div
      ref={setNodeRef}
      data-card={item.id}
      role="listitem"
      tabIndex={0}
      className="lrow press"
      data-selected={selected || open}
      style={isDragging ? { opacity: 0.35 } : undefined}
      {...listeners}
      onClick={(e) => {
        if (Date.now() - drag.endedAt < 250) return;
        if (handlers.selecting || e.metaKey || e.shiftKey) handlers.toggle(item, e.shiftKey);
        else handlers.open(item);
      }}
      onKeyDown={(e) => { if (e.key === 'Enter') (handlers.selecting ? handlers.toggle(item, false) : handlers.open(item)); }}
      onContextMenu={(e) => { e.preventDefault(); handlers.menu(item, { x: e.clientX, y: e.clientY }); }}
    >
      <span className="lthumb">{v.media ? <img src={v.media} alt="" /> : <SourceMark s={s} icon={v.icon} c={c} size={16} />}</span>
      <span className="ellipsis strong" style={{ fontSize: 14 }}>{title}</span>
      <span className="label ellipsis" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><SourceMark s={s} icon={v.icon} c={c} />{s.label}</span>
      <span className="label">{TYPE_LABEL[item.type]}</span>
      <span className="label tnum">{timeAgo(item.created)}{isSorting(item) ? <span style={{ color: 'var(--accent)' }}> · Sorting…</span> : null}</span>
    </div>
  );
});
