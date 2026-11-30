// D02 item detail: a 420px panel over the grid with the same content as the phone's A06.
// It slides in over 280ms and out over 220ms; Esc closes it at once (App sets `instant`).
// Another card while it's open swaps the content with a 150ms fade (keyed body).
import { ArrowUpRight, Check, ChevronDown, Copy, EllipsisVertical, PictureInPicture2, Play, Plus, Trash2, X } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { slug } from '../capture/text';
import { TYPE_LABEL, tagsFor, type ItemType } from '../classify';
import { type Item, getItem, itemBoards, updateItem } from '../db';
import { embedFor } from '../item/embed';
import { fullDate } from '../item/parts';
import { TYPE_ICON } from '../item/TypeSheet';
import { describeSource } from '../sources';
import { useColors } from '../theme';
import { SourceMark } from '../ui/Card';
import { shown, useLive } from './data';
import { img, openUrl, tauri } from './tauri';
import { IconButton, Menu, type MenuEntry } from './ui';

type Anchor = { x: number; y: number; alignRight?: boolean };
const below = (e: React.MouseEvent, alignRight = false): Anchor => {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  return { x: alignRight ? r.right : r.left, y: r.bottom + 6, alignRight };
};

export type DetailActions = {
  close: () => void;
  read: (item: Item) => void;
  goBoard: (id: string) => void;
  addToBoard: (ids: string[], at: Anchor) => void;
  trash: (ids: string[]) => void;
  /** Pop the card out as a floating frame, growing out of the hero (Mac app only). */
  float?: (item: Item, from?: DOMRect) => void;
};

export function DetailPanel({ id, open, instant, actions }: { id: string | null; open: boolean; instant: boolean; actions: DetailActions }) {
  const item = useLive(() => (id ? getItem(id) : null), [id]);
  // Keep showing the last item while the panel slides out.
  const last = useRef<Item | null>(null);
  if (item) last.current = item;
  const shownItem = item ?? last.current;
  // Was it already open last render? Then a new Body is a swap and crossfades (3.2).
  const wasOpen = useRef(false);
  const swap = wasOpen.current && open;
  useEffect(() => { wasOpen.current = open; });
  return (
    <aside className="panel" data-open={open} data-instant={instant} aria-hidden={!open} aria-label="Item">
      {shownItem ? <Body key={shownItem.id} item={shownItem} actions={actions} swap={swap} /> : null}
    </aside>
  );
}

function Body({ item, actions, swap }: { item: Item; actions: DetailActions; swap: boolean }) {
  const c = useColors();
  const [fade] = useState(swap); // decided once, at mount: a later re-render never fades it again
  const boards = useLive(() => itemBoards(item.id), [item.id]);
  const [menu, setMenu] = useState<{ at: Anchor; items: MenuEntry[] } | null>(null);
  const [copied, setCopied] = useState(false);
  const [adding, setAdding] = useState(false);
  const s = describeSource(item.source, item.type);
  const v = shown(item);
  const textual = ['quote', 'note', 'code', 'colour', 'post'].includes(item.type);
  const subtitle = item.type === 'post' ? null
    : [item.author, item.handle, item.type === 'article' && item.readMin ? `${item.readMin} min read` : null].filter(Boolean).join(' · ');
  const copyText = item.url ?? item.text;
  const icon = (I: typeof X, size = 18, color = c.textPrimary) => <I size={size} color={color} strokeWidth={1.75} />;

  const copy = async () => {
    if (!copyText) return;
    await navigator.clipboard.writeText(copyText).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const typeMenu = (e: React.MouseEvent) => setMenu({
    at: below(e),
    items: (Object.keys(TYPE_ICON) as ItemType[]).map((t) => ({ label: TYPE_LABEL[t], icon: t === item.type ? Check : TYPE_ICON[t], onSelect: () => updateItem(item.id, { type: t }) })),
  });
  const more = (e: React.MouseEvent) => setMenu({
    at: below(e, true),
    items: [
      ...(item.url ? [{ label: 'Open original', icon: ArrowUpRight, onSelect: () => openUrl(item.url) }] : []),
      ...(copyText ? [{ label: item.url ? 'Copy link' : 'Copy', icon: Copy, onSelect: copy }] : []),
      { label: 'Add to board', icon: Plus, onSelect: () => actions.addToBoard([item.id], below(e, true)) },
      'sep',
      { label: 'Move to Trash', icon: Trash2, danger: true, onSelect: () => actions.trash([item.id]) },
    ],
  });
  const removeTag = (tag: string) => updateItem(item.id, { tags: item.tags.filter((x) => x !== tag) });

  return (
    <>
      <div className="panel-bar">
        <span className="label strong">{TYPE_LABEL[item.type]}</span>
        <span style={{ display: 'flex', gap: 2 }}>
          {actions.float && item.status === 'ready' ? (
            <IconButton label="Float" hint="F" onClick={(e) => actions.float!(item, e.currentTarget.closest('.panel')?.querySelector('.hero')?.getBoundingClientRect())}>{icon(PictureInPicture2)}</IconButton>
          ) : null}
          {item.url ? <IconButton label="Open original" onClick={() => openUrl(item.url)}>{icon(ArrowUpRight)}</IconButton> : null}
          <IconButton label="More" onClick={more}>{icon(EllipsisVertical)}</IconButton>
          <IconButton label="Close" onClick={actions.close}>{icon(X)}</IconButton>
        </span>
      </div>
      <div className={fade ? 'panel-body swap' : 'panel-body'}>
        <Hero item={item} v={v} />

        {(!textual && item.title) || subtitle ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, userSelect: 'text' }}>
            {!textual && item.title ? <div className="title">{item.title}</div> : null}
            {subtitle ? <div className="label" style={{ fontSize: 14, lineHeight: '19px' }}>{subtitle}</div> : null}
          </div>
        ) : null}

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          {/* The one place the source sits in a pill (DESIGN.md: next to "Open original"). */}
          <span className="pill"><SourceMark s={s} icon={v.icon} c={c} /><span className="ellipsis">{s.label}</span></span>
          {item.url ? (
            <button className="btn btn-quiet press" style={{ height: 32, padding: '0 4px', color: c.textPrimary }} onClick={() => openUrl(item.url)}>
              Open original {icon(ArrowUpRight, 16)}
            </button>
          ) : null}
        </div>
        {item.type === 'article' && item.url ? <button className="btn btn-primary press" onClick={() => actions.read(item)}>Read</button> : null}

        <Section label="Type and tags">
          <div>
            <button className="pill press" style={{ height: 30, fontSize: 13 }} onClick={typeMenu}>
              {(() => { const I = TYPE_ICON[item.type]; return <I size={14} color={c.textPrimary} strokeWidth={1.75} />; })()}
              {TYPE_LABEL[item.type]}
              {icon(ChevronDown, 14, c.textSecondary)}
            </button>
          </div>
          <div className="wrap">
            {item.tags.map((tag) => (
              <button key={tag} className="tag press" aria-label={`Remove tag ${tag}`} onClick={() => removeTag(tag)}>
                <span className="ellipsis">#{tag}</span>{icon(X, 14, c.textSecondary)}
              </button>
            ))}
            {adding ? <TagInput item={item} done={() => setAdding(false)} /> : (
              <button className="square press" aria-label="Add a tag" onClick={() => setAdding(true)}>{icon(Plus, 14, c.textSecondary)}</button>
            )}
          </div>
        </Section>

        <Section label="Boards">
          <div className="wrap" style={{ gap: 8 }}>
            {boards.map((b) => (
              <button key={b.id} className="board-chip press" onClick={() => actions.goBoard(b.id)}>
                <span className="thumb">{b.covers[0] ? <img src={img(b.covers[0]) ?? undefined} alt="" /> : null}</span>
                <span className="ellipsis">{b.name}</span>
              </button>
            ))}
            <button className="square press" style={{ width: 36, height: 36, borderRadius: 10 }} aria-label="Add to board" onClick={(e) => actions.addToBoard([item.id], below(e))}>
              {icon(Plus, 16, c.textSecondary)}
            </button>
          </div>
        </Section>

        <Section label="Note"><NoteField item={item} /></Section>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span className="label">Saved {fullDate(item.created)}</span>
          <span className="actions">
            {copyText ? (
              <button className="btn btn-quiet press" style={{ height: 32, padding: '0 8px' }} onClick={copy}>
                {copied ? <span key="y" style={{ display: 'grid', animation: 'swap 300ms var(--ease-out)' }}>{icon(Check, 16, c.success)}</span> : <span key="n" style={{ display: 'grid' }}>{icon(Copy, 16, c.textSecondary)}</span>}
                {item.url ? 'Copy link' : 'Copy'}
              </button>
            ) : null}
            <button className="btn btn-danger press" style={{ height: 32, padding: '0 8px' }} onClick={() => actions.trash([item.id])}>Move to Trash</button>
          </span>
        </div>
      </div>
      {menu ? <Menu at={menu.at} items={menu.items} onClose={() => setMenu(null)} /> : null}
    </>
  );
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return <div className="section"><span className="label">{label}</span>{children}</div>;
}

function Hero({ item, v }: { item: Item; v: Item }) {
  const c = useColors();
  const [playing, setPlaying] = useState(false);
  const [big, setBig] = useState(false);
  const ratio = (fallback: number) => (item.w && item.h ? Math.min(2.4, Math.max(0.3, item.h / item.w)) : fallback);
  const box = (r: number, children: ReactNode, bg = c.sunken) => (
    <div className="hero" style={{ aspectRatio: `${1} / ${r}`, maxHeight: '60vh', background: bg }}>{children}</div>
  );
  const embed = embedFor(item.url);
  const text = item.text?.trim() ?? '';

  if (item.file && item.type === 'audio') return <audio controls src={item.file} style={{ width: '100%' }} />;
  if (item.file && item.type === 'video') {
    return box(ratio(9 / 16), playing
      ? <video src={item.file} controls autoPlay playsInline />
      : <Poster v={v} onPlay={() => setPlaying(true)} />);
  }
  if (embed || (item.type === 'video' && item.url)) {
    // The isolated page (COEP) can't frame other sites inside the app, so there Play opens the original.
    const inline = embed && !tauri;
    return box(embed?.ratio ?? ratio(9 / 16), playing && inline
      ? <iframe src={embed.src} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" {...{ credentialless: '' }} />
      : <Poster v={v} onPlay={() => (inline ? setPlaying(true) : openUrl(item.url))} />);
  }
  switch (item.type) {
    case 'quote': case 'note':
      return <div className="hero" style={{ background: item.type === 'note' ? c.accentSoft : c.sunken }}>
        <div className="words" style={{ fontFamily: item.type === 'quote' ? 'SchibstedGrotesk-400Italic' : undefined, fontSize: text.length > 280 ? 17 : 20 }}>
          {item.type === 'quote' && !/^["“]/.test(text) ? `“${text}”` : text}
        </div>
      </div>;
    case 'code':
      return <div className="hero" style={{ placeItems: 'stretch' }}><pre className="mono words" style={{ fontSize: 13, lineHeight: '20px', margin: 0, overflowX: 'auto' }}>{text}</pre></div>;
    case 'colour':
      return <div className="hero" style={{ padding: 24, gap: 12 }}><span style={{ width: 120, height: 120, borderRadius: 14, background: text, boxShadow: `inset 0 0 0 1px ${c.mediaOutline}` }} /><span className="mono">{text}</span></div>;
    case 'post':
      return <div className="hero" style={{ placeItems: 'stretch' }}>
        <div className="words" style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 16, lineHeight: '24px' }}>
          <span className="strong" style={{ fontSize: 15 }}>{item.author}{item.handle ? <span className="label" style={{ marginLeft: 6, fontSize: 13 }}>{item.handle}</span> : null}</span>
          {text}
          {v.media ? <img src={v.media} alt="" style={{ borderRadius: 10, width: '100%' }} /> : null}
        </div>
      </div>;
  }
  if (v.media) {
    const r = item.type === 'article' ? 9 / 16 : ratio(item.type === 'design' ? 2.17 : 0.75);
    return <>
      {box(r, <img src={v.media} alt={item.title ?? ''} onClick={() => setBig(true)} style={{ cursor: 'zoom-in' }} />)}
      {big ? <div className="lightbox" onClick={() => setBig(false)} onKeyDown={() => setBig(false)} role="dialog" aria-label="Image"><img src={v.media} alt="" /></div> : null}
    </>;
  }
  return box(0.5, <span style={{ width: 72, height: 72, borderRadius: 18, background: c.surface, display: 'grid', placeItems: 'center' }}>
    <SourceMark s={describeSource(item.source, item.type)} icon={v.icon} c={c} size={32} />
  </span>);
}

function Poster({ v, onPlay }: { v: Item; onPlay: () => void }) {
  return <>
    {v.media ? <img src={v.media} alt="" style={{ objectFit: 'cover' }} /> : null}
    <button className="play press" aria-label="Play" onClick={onPlay}><span><Play size={22} color="#FFFFFF" fill="#FFFFFF" strokeWidth={1.75} /></span></button>
  </>;
}

function TagInput({ item, done }: { item: Item; done: () => void }) {
  const [draft, setDraft] = useState('');
  const q = slug(draft);
  const suggested = [...new Set(tagsFor(item.title, item.text, item.url, item.note))].filter((t) => !item.tags.includes(t) && (!q || t.startsWith(q))).slice(0, 3);
  const add = (raw: string) => {
    const tag = slug(raw);
    if (tag && !item.tags.includes(tag)) updateItem(item.id, { tags: [...item.tags, tag] });
    setDraft('');
  };
  return <>
    <input
      autoFocus
      className="field"
      style={{ width: 160, minHeight: 30, height: 30, padding: '0 12px', borderRadius: 999, fontSize: 13 }}
      placeholder="Add a tag"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') add(draft);
        if (e.key === 'Escape') { e.stopPropagation(); done(); }
      }}
      onBlur={() => { if (q) add(draft); done(); }}
    />
    {suggested.map((t) => <button key={t} className="tag press" onMouseDown={(e) => e.preventDefault()} onClick={() => add(t)}>+ #{t}</button>)}
  </>;
}

/** Saves when it loses focus and when the panel closes. */
function NoteField({ item }: { item: Item }) {
  const [text, setText] = useState(item.note ?? '');
  const latest = useRef(text);
  latest.current = text;
  const save = () => {
    const note = latest.current.trim() || null;
    if (note !== (getItem(item.id)?.note ?? null)) updateItem(item.id, { note });
  };
  useEffect(() => save, []);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const el = ref.current!; el.style.height = '0'; el.style.height = `${el.scrollHeight}px`; }, [text]);
  return <textarea ref={ref} className="field note" placeholder="Add a note" value={text} onChange={(e) => setText(e.target.value)} onBlur={save} rows={1} />;
}

export type { Anchor };
