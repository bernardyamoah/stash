// D03 menu-bar popover (360 x 480), a second web view. SQLite's web storage belongs to the main
// window, so this one never imports db.ts or theme.ts: the main window sends its state over Tauri
// events (App.tsx, tray:*), colours included, and acts on what's clicked here.
import { Check, Search } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import type { Colors } from '../theme';
import { ClipboardArt } from '../ui/IlloArt';
import { css, tokens } from './styles';
import { emitTo, invoke, listen } from './tauri';

export type TrayRow = { id: string; title: string; media: string | null; source: string; time: string };
export type TrayState = { colors: Colors; capture: { on: boolean; linksOnly: boolean }; recent: TrayRow[]; clipAt: number };

const trayCss = String.raw`
body{background:transparent}
.tray{position:fixed;inset:0;background:var(--surface);border:1px solid var(--border);border-radius:14px;display:flex;flex-direction:column;overflow:hidden;transform-origin:top center}
.tray[data-grow=true]{animation:pop 180ms var(--ease-out)}
.tray-head{height:52px;flex:none;display:grid;align-items:center;padding:0 16px}
.tray-head>*{grid-area:1/1;display:flex;align-items:center;gap:8px;transition:opacity 180ms var(--ease-out),filter 180ms var(--ease-out)}
.tray-head>[data-on=false]{opacity:0;filter:blur(2px)}
.trow{display:flex;align-items:center;gap:12px;height:52px;padding:0 10px;border-radius:10px;width:100%}
.trow.new{animation:drop 200ms var(--ease-out)}
.trow .lthumb{width:40px;height:40px;flex:none}
@media (hover:hover) and (pointer:fine){.trow:hover{background:var(--sunken)}}
@keyframes drop{from{opacity:0;transform:translateY(-4px)}}
`;

export function Tray() {
  const [state, setState] = useState<TrayState | null>(null);
  const [grow, setGrow] = useState<{ n: number; on: boolean }>({ n: 0, on: true });
  const [q, setQ] = useState('');
  const [saved, setSaved] = useState(false);
  const seen = useRef<Set<string> | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const offs = [
      listen<TrayState>('tray:state', setState),
      // Opened from the icon it grows from the icon; from the hotkey it appears at once (3.5).
      listen<boolean>('tray:shown', (animate) => {
        setGrow((g) => ({ n: g.n + 1, on: animate }));
        emitTo('main', 'tray:hello');
        setTimeout(() => input.current?.focus(), 0);
      }),
    ];
    emitTo('main', 'tray:hello');
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') invoke('hide_tray'); };
    addEventListener('keydown', key);
    return () => { offs.forEach((off) => off()); removeEventListener('keydown', key); };
  }, []);

  // A clipboard save while open: the header says so for 2s, then goes back.
  useEffect(() => {
    if (!state?.clipAt || Date.now() - state.clipAt > 2000) return;
    setSaved(true);
    const t = setTimeout(() => setSaved(false), 2000);
    return () => clearTimeout(t);
  }, [state?.clipAt]);

  // Rows that weren't there last time drop in (3.5).
  const rows = state?.recent ?? [];
  useEffect(() => { seen.current = new Set(rows.map((r) => r.id)); });
  if (!state) return null;
  const c = state.colors;
  const isNew = (id: string) => seen.current !== null && !seen.current.has(id);
  const capture = (on: boolean) => emitTo('main', 'tray:capture', { ...state.capture, on });
  const hide = () => invoke('hide_tray');

  return (
    <>
      <style>{tokens(c) + css + trayCss}</style>
      <div key={grow.n} className="tray" data-grow={grow.on}>
        <div className="tray-head">
          <span data-on={!saved} className="title" style={{ fontSize: 17, fontFamily: 'SchibstedGrotesk-600', letterSpacing: '-0.035em' }}>Stash</span>
          <span data-on={saved} className="strong" style={{ fontSize: 14 }}>
            <span style={{ width: 20, height: 20, borderRadius: 10, background: c.success, display: 'grid', placeItems: 'center' }}><Check size={13} color="#FFFFFF" strokeWidth={2.25} /></span>
            Saved from clipboard
          </span>
        </div>
        <div style={{ padding: '0 12px 10px' }}>
          <form className="search" style={{ maxWidth: 'none' }} onSubmit={(e) => { e.preventDefault(); if (q.trim()) { emitTo('main', 'tray:search', q.trim()); setQ(''); hide(); } }}>
            <Search size={16} color={c.textSecondary} strokeWidth={1.75} />
            <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search Stash" aria-label="Search Stash" />
          </form>
        </div>
        <div className="srow" style={{ minHeight: 48, padding: '0 16px', borderBottom: `1px solid ${c.border}`, borderTop: `1px solid ${c.border}` }}>
          <span className="grow strong" style={{ fontSize: 14 }}>Clipboard capture</span>
          <span className="label" style={{ marginRight: 4 }}>{state.capture.on ? 'On' : 'Off'}</span>
          <button role="switch" aria-checked={state.capture.on} aria-label="Clipboard capture" className="toggle" onClick={() => capture(!state.capture.on)} />
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '10px 6px' }}>
          {rows.length ? <div className="label strong" style={{ padding: '0 10px 6px' }}>Recent</div> : null}
          {rows.length ? rows.map((r) => (
            <button key={r.id} className={isNew(r.id) ? 'trow new press' : 'trow press'} onClick={() => { emitTo('main', 'tray:open', r.id); hide(); }}>
              <span className="lthumb">{r.media ? <img src={r.media} alt="" /> : null}</span>
              <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0, textAlign: 'left' }}>
                <span className="ellipsis strong" style={{ fontSize: 14, lineHeight: '19px' }}>{r.title}</span>
                <span className="label ellipsis">{r.source} · {r.time}</span>
              </span>
            </button>
          )) : (
            <div className="empty" style={{ height: '100%', justifyContent: 'center', padding: '0 16px' }}>
              <span className="illo"><ClipboardArt c={c} /></span>
              <span className="empty-line">Copy a link or image and it shows up here.</span>
            </div>
          )}
        </div>
        <div style={{ padding: 10, borderTop: `1px solid ${c.border}` }}>
          <button className="btn press" style={{ width: '100%', background: c.sunken }} onClick={() => { emitTo('main', 'tray:main'); hide(); }}>Open Stash</button>
        </div>
      </div>
    </>
  );
}
