// D01 grid: auto-fill masonry columns at least 240px wide, 16px gutters, 32px side margins, with
// Card.tsx inside. The list view is the same items as rows. Cards drag onto boards (D04).
import { useDraggable } from '@dnd-kit/core';
import { Check } from 'lucide-react-native';
import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { TYPE_LABEL } from '../classify';
import { type Item, updateItem } from '../db';
import { fill } from '../save';
import { describeSource, timeAgo } from '../sources';
import { useColors } from '../theme';
import { Card, SourceMark } from '../ui/Card';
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
    case 'article': return (media ? (w * 9) / 16 : 0) + caption + 60;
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

type Props = { items: Item[]; openId: string | null; selected: Set<string>; entering: Map<string, number>; handlers: CardHandlers; frozen?: boolean };

/** `frozen` (the sidebar sliding) keeps the columns as they are; they re-flow once when it settles,
 *  so no card re-renders while the panel moves. */
export function Masonry({ items, openId, selected, entering, handlers, frozen }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const hold = useRef(frozen);
  hold.current = frozen;
  useLayoutEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(() => { if (!hold.current) setWidth(el.clientWidth); });
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  useLayoutEffect(() => { if (!frozen && ref.current) setWidth(ref.current.clientWidth); }, [frozen]);
  const inner = Math.max(0, width - MARGIN * 2);
  const n = Math.max(1, Math.floor((inner + GUTTER) / (MIN + GUTTER)));
  const colW = Math.floor((inner - GUTTER * (n - 1)) / n);
  // Newest first, each card into the shortest column.
  // shortcut: renders every card; virtualise once a library passes a few thousand items.
  const cols = useMemo(() => {
    const out = Array.from({ length: n }, () => ({ h: 0, items: [] as Item[] }));
    for (const item of items) {
      const col = out.reduce((a, b) => (b.h < a.h ? b : a));
      col.items.push(item);
      col.h += estimate(item, colW) + GUTTER;
    }
    return out;
  }, [items, n, colW]);
  useFlip([cols]);
  return (
    <div ref={ref}>
      {width ? (
        <div className="cols">
          {cols.map((col, i) => (
            <div key={i} className="col" style={{ width: colW }}>
              {col.items.map((item) => (
                <GridCard key={item.id} item={item} width={colW} open={item.id === openId} selected={selected.has(item.id)} enter={entering.get(item.id)} handlers={handlers} />
              ))}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

const GridCard = memo(function GridCard({ item, width, open, selected, enter, handlers }: {
  item: Item; width: number; open: boolean; selected: boolean; enter?: number; handlers: CardHandlers;
}) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: item.id, data: { item, width }, disabled: item.status !== 'ready' });
  const mods = useRef({ meta: false, shift: false });
  return (
    <div
      ref={setNodeRef}
      data-card={item.id}
      className={enter === undefined ? 'dcard' : 'dcard enter'}
      style={enter ? { animationDelay: `${enter}ms` } : undefined}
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
  const title = item.title ?? item.text?.split('\n')[0] ?? item.url?.replace(/^https?:\/\/(www\.)?/, '') ?? TYPE_LABEL[item.type];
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
      <span className="label tnum">{timeAgo(item.created)}</span>
    </div>
  );
});
