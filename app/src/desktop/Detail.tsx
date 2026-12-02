// D02 item detail, E+ sheet (picked 30 Nov 2026, after Synara's right dock): a 440px sheet over the grid.
// It slides in over 280ms and out over 220ms; Esc closes it at once (App sets `instant`).
// Another card while it's open swaps the content with a 150ms fade (keyed body).
import { ArrowUpRight, BookOpen, Calendar, Check, ScanSearch, ChevronDown, ChevronRight, ChevronUp, Copy, Ellipsis, Hash, LayoutGrid, Link2, PictureInPicture2, Play, Plus, Ruler, Shapes, Trash2, X } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { slug } from '../capture/text';
import { TYPE_LABEL, tagsFor, type ItemType } from '../classify';
import { type Item, getItem, itemBoards, updateItem } from '../db';
import { embedFor } from '../item/embed';
import { fullDate } from '../item/parts';
import { TYPE_ICON } from '../item/TypeSheet';
import { describeSource } from '../sources';
import { isPaired } from '../sync';
import { type Scan, scan } from '../sync/scan';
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
  /** The previous (-1) or next (1) card in the grid, or null at either end. */
  step: (d: -1 | 1) => (() => void) | null;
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
    <>
      {/* The grid behind the sheet blurs and dims; a click on it closes the sheet. */}
      <div className="panel-veil" data-open={open} data-instant={instant} aria-hidden onClick={() => actions.close()} />
      <aside className="panel" data-open={open} data-instant={instant} aria-hidden={!open} aria-label="Item">
        {shownItem ? <Body key={shownItem.id} item={shownItem} actions={actions} swap={swap} /> : null}
      </aside>
    </>
  );
}

// Which way the last ↑/↓ went, read once by the next Body: down brings the next save up from below, up from above.
let stepped: -1 | 0 | 1 = 0;

function Body({ item, actions, swap }: { item: Item; actions: DetailActions; swap: boolean }) {
  const c = useColors();
  const [fade] = useState(swap); // decided once, at mount: a later re-render never fades it again
  const [dir] = useState(() => { const d = stepped; stepped = 0; return d; });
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
  const icon = (I: typeof X, size = 16, color = c.textPrimary) => <I size={size} color={color} strokeWidth={1.75} />;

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
    at: below(e),
    items: [
      ...(copyText ? [{ label: item.url ? 'Copy link' : 'Copy', icon: Copy, onSelect: copy }] : []),
      { label: 'Add to board', icon: Plus, onSelect: () => actions.addToBoard([item.id], below(e, true)) },
      'sep',
      { label: 'Move to Trash', icon: Trash2, danger: true, onSelect: () => actions.trash([item.id]) },
    ],
  });
  // Length and size, for what has them; the source, unless it only repeats the type (a local file's does).
  const secs = item.duration ? Math.round(item.duration / 1000) : 0;
  const facts = [secs ? `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}` : null, item.w && item.h ? `${item.w} × ${item.h}` : null].filter((f): f is string => !!f);
  const mark = <><SourceMark s={s} icon={v.icon} c={c} /><span className="ellipsis">{s.label}</span></>;
  const source = s.label === TYPE_LABEL[item.type] ? null
    : item.url ? <button className="src press" onClick={() => openUrl(item.url)}>{mark}{icon(ArrowUpRight, 14, c.textSecondary)}</button>
      : <span className="src">{mark}</span>;
  const removeTag = (tag: string) => updateItem(item.id, { tags: item.tags.filter((x) => x !== tag) });

  const [tab, setTab] = useState<'details' | 'seen'>('details');
  const [noteOpen, setNoteOpen] = useState(true);
  // Paired libraries always get the tab, to say whether Stash has scanned this save; a local one only when there is something seen.
  const seen = !!(item.seen || item.seenText) || (isPaired() && item.status === 'ready');
  const prev = actions.step(-1);
  const next = actions.step(1);
  const primary = item.type === 'article' && item.url ? { label: 'Read', I: BookOpen, run: () => actions.read(item) }
    : actions.float && item.status === 'ready' ? { label: 'Float', I: PictureInPicture2, run: (e: React.MouseEvent) => actions.float!(item, (e.currentTarget as HTMLElement).closest('.panel')?.querySelector('.hero')?.getBoundingClientRect()) }
    : null;
  const fact = (I: typeof X, k: string, v: ReactNode, end?: ReactNode) => (
    <div className="fact">
      <span className="k">{icon(I, 15, c.textTertiary)}{k}</span>
      <span className="v">{v}</span>
      {end}
    </div>
  );
  const plus = (label: string, onClick: (e: React.MouseEvent) => void) => <button className="end press" aria-label={label} onClick={onClick}>{icon(Plus, 14, c.textSecondary)}</button>;

  return (
    <>
      {/* E+: the header keeps only the tabs, previous and next, and close; the rest sits under the title. */}
      <div className="panel-bar">
        <span className="ptabs" role="tablist">
          <button role="tab" className="ptab press" aria-selected={tab === 'details'} onClick={() => setTab('details')}>Details</button>
          {seen ? <button role="tab" className="ptab press" aria-selected={tab === 'seen'} onClick={() => setTab('seen')}>Seen by Stash</button> : null}
        </span>
        <span style={{ display: 'flex', gap: 2 }}>
          <IconButton label="Previous" onClick={() => { if (prev) { stepped = -1; prev(); } }}>{icon(ChevronUp, 16, prev ? c.textSecondary : c.textTertiary)}</IconButton>
          <IconButton label="Next" onClick={() => { if (next) { stepped = 1; next(); } }}>{icon(ChevronDown, 16, next ? c.textSecondary : c.textTertiary)}</IconButton>
          <IconButton label="Close" hint="escape" onClick={actions.close}>{icon(X, 16, c.textSecondary)}</IconButton>
        </span>
      </div>
      <div className={fade ? `panel-body swap${dir ? (dir > 0 ? ' from-below' : ' from-above') : ''}` : 'panel-body'}>
        {tab === 'seen' ? (
          <div className="facts-list">
            <ScanRow item={item} fact={fact} />
            {item.seen ? fact(Shapes, 'Seen', <span style={{ userSelect: 'text' }}>{item.seen}</span>) : null}
            {item.seenText ? fact(Hash, 'Text', <span style={{ userSelect: 'text' }}>{item.seenText}</span>) : null}
          </div>
        ) : (
          <>
            <Hero item={item} v={v} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, userSelect: 'text' }}>
              {!textual && (item.title ?? item.seen) ? <div className="ptitle">{item.title ?? item.seen}</div> : null}
              <div className="label" style={{ fontSize: 13, lineHeight: '18px' }}>{[...new Set([subtitle || s.label, TYPE_LABEL[item.type]].filter(Boolean))].join(' · ')}</div>
            </div>
            <div className="pactions">
              {primary ? <button className="btn btn-primary press" onClick={primary.run}>{icon(primary.I, 14, c.onInk)}{primary.label}</button> : null}
              {item.url ? <button className="btn btn-sunken press" onClick={() => openUrl(item.url)}>{icon(ArrowUpRight, 14, c.textSecondary)}Open original</button> : null}
              <button className="btn btn-sunken press pmore" aria-label="More" onClick={more}>{icon(Ellipsis, 15, c.textSecondary)}</button>
            </div>
            <div className="facts-list">
              {source ? fact(Link2, 'Source', source) : null}
              <button className="fact press" onClick={typeMenu}>
                <span className="k">{icon(Shapes, 15, c.textTertiary)}Type</span>
                <span className="v">{TYPE_LABEL[item.type]}{icon(ChevronDown, 13, c.textTertiary)}</span>
              </button>
              {fact(LayoutGrid, 'Boards', <>
                {boards.map((b) => (
                  <button key={b.id} className="board-chip press" onClick={() => actions.goBoard(b.id)}>
                    <span className="thumb">{b.covers[0] ? <img src={img(b.covers[0]) ?? undefined} alt="" /> : null}</span>
                    <span className="ellipsis">{b.name}</span>
                  </button>
                ))}
                {boards.length ? null : <span className="none">None</span>}
              </>, plus('Add to board', (e) => actions.addToBoard([item.id], below(e, true))))}
              {fact(Hash, 'Tags', <>
                {item.tags.map((tag) => (
                  <button key={tag} className="tag press" aria-label={`Remove tag ${tag}`} onClick={() => removeTag(tag)}>
                    <span className="ellipsis">#{tag}</span>{icon(X, 12, c.textSecondary)}
                  </button>
                ))}
                {adding ? <TagInput item={item} done={() => setAdding(false)} /> : item.tags.length ? null : <span className="none">None</span>}
              </>, plus('Add a tag', () => setAdding(true)))}
              {facts.length ? fact(Ruler, secs ? 'Length' : 'Size', <span className="tnum">{facts.join(' · ')}</span>) : null}
              {fact(Calendar, 'Saved', <span className="tnum">{fullDate(item.created)}</span>, copied ? <span className="end">{icon(Check, 14, c.success)}</span> : undefined)}
            </div>
            <div className="psection">
              <button className="psection-head press" aria-expanded={noteOpen} onClick={() => setNoteOpen(!noteOpen)}>Note{icon(noteOpen ? ChevronDown : ChevronRight, 14, c.textTertiary)}</button>
              {noteOpen ? <NoteField item={item} /> : null}
            </div>
          </>
        )}
      </div>
      {menu ? <Menu at={menu.at} items={menu.items} onClose={() => setMenu(null)} /> : null}
    </>
  );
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
      style={{ width: 160, minHeight: 26, height: 26, padding: '0 12px', borderRadius: 999, fontSize: 13 }}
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
  // An empty note offers what the AI saw, greyed out; Keep makes it the note, typing replaces it.
  const offer = !text && item.seen ? item.seen : null;
  const keep = () => { setText(offer!); latest.current = offer!; save(); };
  return (
    <div className="note-wrap">
      <textarea ref={ref} className="field note" placeholder={offer ?? 'Add a note'} value={text} onChange={(e) => setText(e.target.value)} onBlur={save} rows={1} />
      {offer ? <button className="btn press note-keep" onClick={keep}>Keep</button> : null}
    </div>
  );
}

export type { Anchor };

/** "Seen by Stash": whether the library has scanned this save, and a button to scan it now. */
function ScanRow({ item, fact }: { item: Item; fact: (I: typeof X, k: string, v: ReactNode, end?: ReactNode) => ReactNode }) {
  const [res, setRes] = useState<Scan | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!isPaired()) return;
    let live = true;
    setRes(null); setFailed(false);
    scan(item.id).then((r) => live && setRes(r)).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [item.id]);
  if (!isPaired()) return null;
  const run = () => {
    setBusy(true); setFailed(false);
    scan(item.id, true).then(setRes).catch(() => setFailed(true)).finally(() => setBusy(false));
  };
  const scanned = res?.state === 'done';
  const text = failed ? 'Couldn’t reach your library'
    : !res ? 'Checking…'
    : res.state === 'off' ? 'Scanning is resting'
    : scanned ? 'Scanned'
    : res.state === 'unsynced' ? 'Not synced yet'
    : res.rested ? 'Today’s scanning is used up. It carries on tomorrow.'
    : res.state === 'failed' ? 'Couldn’t scan this one' : 'Not scanned yet';
  const canScan = !!res && res.state !== 'off' && res.state !== 'unsynced' && !scanned && !res.rested;
  return fact(ScanSearch, 'Stash', text, canScan || failed ? (
    <button className="btn btn-sunken press" disabled={busy} onClick={run}>{busy ? 'Scanning…' : res?.state === 'failed' || failed ? 'Try again' : 'Scan now'}</button>
  ) : null);
}
