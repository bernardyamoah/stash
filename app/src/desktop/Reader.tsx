// D08 reader: the article's own text in a centred 680px column, title at 40/46.
// Reuses the phone reader's readability pass (item/readable.ts) and its size steps.
import { Storage } from 'expo-sqlite/kv-store';
import { ArrowLeft, ArrowUpRight } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import type { Item } from '../db';
import { type Block, type Run, enough, readable } from '../item/readable';
import { describeSource } from '../sources';
import { font, useColors } from '../theme';
import { SourceMark, Spinner } from '../ui/Card';
import { shown } from './data';
import { openUrl } from './tauri';
import { IconButton } from './ui';

const SIZES = [16, 18, 20, 22];
const KEY = 'reader.size'; // shared with the phone reader

export function Reader({ item, onClose }: { item: Item; onClose: () => void }) {
  const c = useColors();
  const [blocks, setBlocks] = useState<Block[] | null>(null);
  const [size, setSize] = useState(() => Number(Storage.getItemSync(KEY)) || 18);
  const s = describeSource(item.source, item.type);
  const v = shown(item);

  useEffect(() => {
    if (!item.url) return setBlocks([]);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    fetch(item.url, { signal: ctrl.signal, headers: { Accept: 'text/html' } })
      .then((res) => (res.ok ? res.text() : ''))
      .then((html) => setBlocks(readable(html.slice(0, 3_000_000), item.url ?? undefined)))
      .catch(() => setBlocks([]))
      .finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [item.url]);

  const pick = (n: number) => { setSize(n); Storage.setItemSync(KEY, String(n)); };
  const meta = [item.readMin ? `${item.readMin} min read` : null, item.author].filter(Boolean).join(' · ');
  const body = { fontSize: size, lineHeight: `${Math.round(size * 1.6)}px` };

  return (
    <div className="reader" role="dialog" aria-label={item.title ?? 'Reader'}>
      <div className="reader-bar">
        <IconButton label="Back" onClick={onClose}><ArrowLeft size={16} color={c.textPrimary} strokeWidth={1.75} /></IconButton>
        <span style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <SourceMark s={s} icon={v.icon} c={c} /><span className="label strong">{s.label}</span>
        </span>
        <span className="seg" role="radiogroup" aria-label="Text size">
          {SIZES.map((n) => (
            <button key={n} role="radio" aria-checked={n === size} aria-label={`${n} point`} onClick={() => pick(n)}
              style={{ width: 30, fontSize: 10 + (n - 16) / 2 + 2, fontFamily: 'SchibstedGrotesk-450', color: n === size ? c.textPrimary : c.textSecondary }}>A</button>
          ))}
        </span>
        {item.url ? <IconButton label="Open original" onClick={() => openUrl(item.url)}><ArrowUpRight size={16} color={c.textPrimary} strokeWidth={1.75} /></IconButton> : null}
      </div>
      <div className="scroll">
        <article className="reader-col" style={body}>
          {meta ? <span className="label" style={{ fontSize: 13 }}>{meta}</span> : null}
          {item.title ? <h1>{item.title}</h1> : null}
          {v.media ? <img src={v.media} alt="" style={{ width: '100%', aspectRatio: '16 / 9', objectFit: 'cover', borderRadius: 14, boxShadow: `inset 0 0 0 1px ${c.mediaOutline}` }} /> : null}
          {blocks === null ? (
            <span style={{ display: 'grid', placeItems: 'center', padding: 24 }}><Spinner color={c.textSecondary} size={20} /></span>
          ) : enough(blocks) ? (
            blocks.map((b, i) => {
              switch (b.kind) {
                case 'h2': return <h2 key={i} style={{ fontSize: size + 4 }}><Runs runs={b.runs} /></h2>;
                case 'h3': return <h3 key={i} style={{ fontSize: size + 1 }}><Runs runs={b.runs} /></h3>;
                case 'li':
                  return (
                    <div key={i} style={{ display: 'flex', gap: 10, maxWidth: '65ch' }}>
                      <span style={{ minWidth: 22, color: c.textSecondary, fontVariantNumeric: 'tabular-nums' }}>{b.n ? `${b.n}.` : '•'}</span>
                      <span><Runs runs={b.runs} /></span>
                    </div>
                  );
                case 'quote':
                  return <blockquote key={i} style={{ fontFamily: font.w400, borderLeftColor: c.textTertiary }}><Runs runs={b.runs} /></blockquote>;
                case 'img': return <Figure key={i} src={b.src} caption={b.caption} />;
                case 'pre':
                  return <pre key={i} style={{ margin: 0, padding: '12px 14px', borderRadius: 10, background: c.sunken, overflowX: 'auto', font: `14px/21px ${font.mono}`, color: c.textPrimary }}>{b.text}</pre>;
                case 'hr': return <hr key={i} style={{ width: 48, margin: '8px auto', border: 0, borderTop: `1px solid ${c.border}` }} />;
                default: return <p key={i}><Runs runs={b.runs} /></p>;
              }
            })
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'flex-start' }}>
              {item.text ? <p>{item.text}</p> : null}
              <button className="btn btn-primary press" onClick={() => openUrl(item.url)}>Open original <ArrowUpRight size={16} color={c.onInk} strokeWidth={1.75} /></button>
            </div>
          )}
        </article>
      </div>
    </div>
  );
}

function Runs({ runs }: { runs: Run[] }) {
  const c = useColors();
  return (
    <>
      {runs.map((r, k) => {
        const style = {
          fontFamily: r.b ? font.w600 : r.i ? font.w400i : undefined,
          ...(r.code ? { fontFamily: font.mono, fontSize: '0.85em' } : null),
        };
        return r.href ? (
          <a key={k} href={r.href} onClick={(e) => { e.preventDefault(); openUrl(r.href); }} style={{ ...style, color: c.accentInk, textDecoration: 'underline' }}>{r.text}</a>
        ) : <span key={k} style={style}>{r.text}</span>;
      })}
    </>
  );
}

/** An article image at its own shape, outlined like the cover, with its caption; gone if it fails to load. */
function Figure({ src, caption }: { src: string; caption?: string }) {
  const c = useColors();
  const [gone, setGone] = useState(false);
  if (gone) return null;
  return (
    <figure style={{ margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <img src={src} alt={caption ?? ''} loading="lazy" referrerPolicy="no-referrer" onError={() => setGone(true)}
        style={{ width: '100%', borderRadius: 12, outline: `1px solid ${c.mediaOutline}`, outlineOffset: -1, background: c.sunken }} />
      {caption ? <figcaption style={{ fontSize: 13, lineHeight: '18px', color: c.textSecondary }}>{caption}</figcaption> : null}
    </figure>
  );
}
