// Pairing v2 on the Mac and the web app (stash.pen Desktop › Pairing v2, design-pass/pairing/FLOW.md):
// D20 the devices popover on sidebar C's sync icon, D20b Add a device, D22 Connected, D24 How do I
// connect?, and the join flow D21 (the question), D21b (type the code), D22b (Mac joined), D23 errors.
// The recovery code (stash.pen "Recovery variants · phone", A chosen) is a dialog here, and D21b links
// to sixteen boxes for typing one.
// Built on src/sync's exports only. The library address is built in; "Use your own server" holds it.
import { Button } from '@ui-sdk/react/button';
import {
  ArrowLeft, Check, ChevronRight, CirclePlay, CircleX, CloudAlert, CloudCheck, CloudDownload, CloudOff, CloudSync, Copy, KeyRound, Laptop, Link, Plus,
  Puzzle, Smartphone, Timer, TimerOff, WifiOff, X,
} from 'lucide-react-native';
import qrcode from 'qrcode-generator';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { allItems, type Item } from '../db';
import { ago } from '../settings/Pairing';
import { libraryCounts } from '../settings/prefs';
import { claimCode, connectFirstDevice, createLibrary, listDevices, makePairCode, syncNow, type Pairing, libraryUrl } from '../sync';
import { SyncError, normalizeCode } from '../sync/engine';
import { useColors } from '../theme';
import { pref, shown, useLive } from './data';
import { tauri } from './tauri';
import { toast } from './toast';
import { Close, Dialog } from './ui';

/** The library the Mac and web builds use unless "Use your own server" says otherwise. */
// Read at use time, not import: storage isn't ready until the web layout has warmed the database.
export const defaultLibrary = () => libraryUrl();

const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
/** How this device names itself to the library. */
export const DEVICE_NAME = tauri ? (/Windows/.test(ua) ? 'Windows PC' : 'Mac') : `${browser} (web)`;
const THIS = tauri ? (/Windows/.test(ua) ? 'This PC' : 'This Mac') : 'This browser';

type Device = Awaited<ReturnType<typeof listDevices>>[number];
const KindIcon = ({ kind, size = 16, color }: { kind: string; size?: number; color: string }) => {
  const Icon = kind === 'phone' ? Smartphone : kind === 'extension' ? Puzzle : Laptop;
  return <Icon size={size} color={color} strokeWidth={1.75} />;
};

// ── The sync icon and D20 ───────────────────────────────────────────────────

/** Sync state as the sidebar shows it: an icon and a plain value. */
export function syncState(p: Pairing, busy: boolean) {
  if (p.state === 'unpaired') return { kind: 'off' as const, label: 'Not connected', value: '' };
  if (p.error) return { kind: 'error' as const, label: 'Not synced', value: p.error };
  if (busy || !p.lastSync) return { kind: 'syncing' as const, label: 'Syncing', value: '' };
  const a = ago(p.lastSync);
  return { kind: 'ok' as const, label: 'Synced', value: a.charAt(0).toUpperCase() + a.slice(1) };
}

export function SyncIcon({ kind, size = 18 }: { kind: ReturnType<typeof syncState>['kind']; size?: number }) {
  const c = useColors();
  if (kind === 'off') return <CloudOff size={size} color={c.textTertiary} strokeWidth={1.75} />;
  if (kind === 'error') return <CloudAlert size={size} color={c.danger} strokeWidth={1.75} />;
  if (kind === 'syncing') return <span className="spin-slow"><CloudSync size={size} color={c.textSecondary} strokeWidth={1.75} /></span>;
  return <CloudCheck size={size} color={c.success} strokeWidth={1.75} />;
}

/** D20: grows from the sync icon (origin bottom left, 0.96 to 1 over 180ms). Esc and a click outside close it at once. */
export function DevicesPopover({ anchor, pairing, busy, onSync, onAdd, onConnect, onClose }: {
  anchor: DOMRect; pairing: Pairing; busy: boolean; onSync: () => void; onAdd: () => void; onConnect: () => void; onClose: () => void;
}) {
  const c = useColors();
  const ref = useRef<HTMLDivElement>(null);
  const [me, setMe] = useState<Device | null>(null);
  const paired = pairing.state === 'paired';
  useEffect(() => { if (paired) listDevices().then((d) => setMe(d.find((x) => x.current) ?? null)).catch(() => {}); }, [paired]);
  useEffect(() => {
    // The trigger toggles it itself, so a press there isn't an outside click
    const down = (e: PointerEvent) => { const t = e.target as Element; if (!ref.current?.contains(t) && !t.closest?.('[data-devices-trigger]')) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    addEventListener('pointerdown', down, true);
    addEventListener('keydown', key, true);
    return () => { removeEventListener('pointerdown', down, true); removeEventListener('keydown', key, true); };
  }, [onClose]);
  useLayoutEffect(() => { ref.current?.querySelector<HTMLButtonElement>('.dev-row')?.focus({ preventScroll: true }); }, []);
  const s = syncState(pairing, busy);
  return (
    <div ref={ref} role="dialog" aria-label="Devices" className="pop devpop" style={{ left: Math.max(8, anchor.left - 6), bottom: innerHeight - anchor.top + 8, transformOrigin: 'bottom left' }}>
      {paired ? (
        <>
          <button className="dev-row" aria-label={`${s.label}${s.value ? `, ${s.value}` : ''}. Sync now`} onClick={onSync}>
            <SyncIcon kind={s.kind} />
            <span className="grow ellipsis">{s.label}</span>
            <span className="label ellipsis dev-value" style={{ color: s.kind === 'error' ? c.danger : undefined }}>{s.value}</span>
          </button>
          <div className="menu-sep" />
          <div className="dev-row static">
            <KindIcon kind="desktop" size={16} color={c.textSecondary} />
            <span className="grow ellipsis">{me?.name ?? DEVICE_NAME}</span>
            <span className="label">{THIS}</span>
          </div>
          <button className="dev-row add" onClick={onAdd}><Plus size={16} color={c.textPrimary} strokeWidth={1.75} /><span className="grow">Add a device</span></button>
        </>
      ) : (
        <>
          <div className="dev-row static"><CloudOff size={16} color={c.textTertiary} strokeWidth={1.75} /><span className="grow">Not connected</span></div>
          <div className="menu-sep" />
          <button className="dev-row add" onClick={onConnect}><Link size={16} color={c.textPrimary} strokeWidth={1.75} /><span className="grow">Connect a device</span></button>
        </>
      )}
    </div>
  );
}

// ── D20b Add a device, D22 Connected ────────────────────────────────────────

export function QR({ text, size }: { text: string; size?: number }) {
  const path = useMemo(() => {
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    const n = q.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) if (q.isDark(r, col)) d += `M${col} ${r}h1v1h-1z`;
    return { d, n };
  }, [text]);
  return <svg viewBox={`0 0 ${path.n} ${path.n}`} width={size} height={size} shapeRendering="crispEdges"><path d={path.d} fill="#0D0D12" /></svg>;
}

const TEN_MINUTES = 600;
const spaced = (code: string) => { const p = code.replace(/[^0-9A-Z]/gi, '').toUpperCase(); return `${p.slice(0, 4)} ${p.slice(4)}`; };

export function AddDevice({ onClose, onHow }: { onClose: () => void; onHow: () => void }) {
  const c = useColors();
  const [code, setCode] = useState<{ code: string; expiresAt: number; qr: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [joined, setJoined] = useState<Device | null>(null);
  const known = useRef<Set<string> | null>(null);
  const fresh = () => { setError(null); makePairCode().then(setCode).catch((e) => setError(e instanceof SyncError && e.status === 0 ? noAnswer() : (e as Error).message)); };
  useEffect(fresh, []);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const left = code ? Math.max(0, Math.round((code.expiresAt - now) / 1000)) : TEN_MINUTES;
  // At 0:00 a new pair swaps in; nothing else moves.
  useEffect(() => { if (code && left === 0) fresh(); }, [left === 0]); // eslint-disable-line react-hooks/exhaustive-deps
  // A new device in the library means the code was used: the dialog swaps to Connected.
  useEffect(() => {
    if (joined) return;
    let live = true;
    const look = () => listDevices().then((list) => {
      if (!live) return;
      if (!known.current) { known.current = new Set(list.map((d) => d.id)); return; }
      const added = list.find((d) => !known.current!.has(d.id));
      if (added) setJoined(added);
    }).catch(() => {});
    look();
    const t = setInterval(look, 2500);
    return () => { live = false; clearInterval(t); };
  }, [joined]);

  if (joined) {
    return (
      <Dialog title="Connected" showTitle={false} className="center" onClose={onClose} actions={<Close data-variant="solid" className="wide">Done</Close>}>
        <Tick />
        <div className="title">Connected</div>
        <span className="dev-chip"><KindIcon kind={joined.kind} color={c.textSecondary} />{joined.name}</span>
      </Dialog>
    );
  }
  return (
    <Dialog title="Add a device" className="center add-device" onClose={onClose} actions={<>
      <Button onClick={onHow}><CirclePlay size={16} color="currentColor" strokeWidth={1.75} />How do I connect?</Button>
      <span className="spacer" />
      <Close data-variant="solid">Done</Close>
    </>}>
      {error ? <div className="pair-error"><NoAnswerIcon size={16} color={c.textPrimary} strokeWidth={1.75} />{error}<button className="btn btn-line press" onClick={fresh}>Try again</button></div> : (
        <div className="pair-body">
          <div className="qr big" key={code?.code ?? 'wait'} data-swap={code ? true : undefined}>{code ? <QR text={code.qr} /> : null}<span className="qr-mark"><Mark size={26} /></span></div>
          <div className="pair-code mono" aria-label={code ? `Code ${code.code.split('').join(' ')}` : 'Getting a code'}>{code ? spaced(code.code) : ' '}</div>
          <span className="label pair-rule">The new device scans it (or types it).</span>
          <div className="countdown">
            <span className="label tnum"><Timer size={14} color={c.textSecondary} strokeWidth={1.75} />New code in {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
            <span className="track"><i style={{ transform: `scaleX(${left / TEN_MINUTES})` }} /></span>
          </div>
        </div>
      )}
    </Dialog>
  );
}

const Tick = () => <span className="tick" aria-hidden><Check size={30} color="#fff" strokeWidth={2.5} /></span>;

/** A1 as a dialog: the library's recovery code, shown once, after a library starts here or New code. */
export function RecoveryDialog({ code, onClose }: { code: string; onClose: () => void }) {
  const c = useColors();
  const p = code.replace(/-/g, '');
  const copy = () => navigator.clipboard.writeText(code).then(() => toast('Copied'), () => toast("Couldn't copy", { error: true }));
  return (
    <Dialog title="Recovery code" showTitle={false} className="center recovery" onClose={onClose} actions={<Close data-variant="solid" className="wide">Done</Close>}>
      <span className="key-tile" aria-hidden><KeyRound size={26} color={c.textPrimary} strokeWidth={1.75} /></span>
      <div className="title">Recovery code</div>
      <div className="rec-card">
        <div className="pair-code mono" aria-label={`Recovery code ${p.split('').join(' ')}`}>{`${spaced(p.slice(0, 8))}\n${spaced(p.slice(8))}`}</div>
        <Button onClick={copy}><Copy size={16} color="currentColor" strokeWidth={1.75} />Copy</Button>
      </div>
    </Dialog>
  );
}

export const Mark = ({ size = 22 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden>
    <rect width={16} height={16} rx={3.75} fill="var(--accent)" />
    <rect x={3} y={3} width={4} height={7} rx={1.25} fill="#FFFFFF" />
    <rect x={9} y={6} width={4} height={7} rx={1.25} fill="#FFFFFF" />
  </svg>
);

// ── D24 How do I connect? ───────────────────────────────────────────────────

/** The typing demo at its beat 3 (FLOW.md: the still used where it doesn't play): the phone shows the
 *  code, the Mac's eight boxes are filled. */
function Demo() {
  return (
    <div className="pdemo" aria-hidden>
      <div className="pdemo-mac">
        <div className="pdemo-screen">
          <span className="pdemo-side"><i /><i /><i /><i /></span>
          <span className="pdemo-dialog"><i className="bar" /><span className="boxes">{'K7QM8XPL'.split('').map((ch, i) => <b key={i}>{ch}</b>)}</span><i className="btn" /></span>
        </div>
        <span className="pdemo-base" />
      </div>
      <div className="pdemo-phone"><span className="pdemo-qr"><QR text="stash://pair?c=K7QM8XPL" /></span><span className="mono">K7QM 8XPL</span></div>
    </div>
  );
}

export function HowDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="How do I connect?" showTitle={false} className="center how-dialog" onClose={onClose} actions={<Close data-variant="solid">Got it</Close>}>
      <Demo />
      <p className="rule">The device you already use shows a code. The new device scans it (or types it).</p>
    </Dialog>
  );
}

// ── D21, D21b, D22b, D23: joining from this device ──────────────────────────

type Step = 'ask' | 'server' | 'code' | 'recovery' | 'saved' | 'connected';
type Fail = { icon: 'expired' | 'wrong' | 'offline'; text: string } | null;

/** No answer at all: the Wi-Fi when the browser says it's down, otherwise the library itself. */
const noAnswer = () => (navigator.onLine ? "Can't reach your library." : 'No internet.');
function NoAnswerIcon(p: { size: number; color: string; strokeWidth: number }) {
  return navigator.onLine ? <CloudOff {...p} /> : <WifiOff {...p} />;
}

function failOf(e: unknown): Fail {
  const s = e instanceof SyncError ? e.status : -1;
  if (s === 0) return { icon: 'offline', text: noAnswer() };
  if (s === 410) return { icon: 'expired', text: 'This code expired. Ask for a new one.' };
  if (s === 404 || s === 400) return { icon: 'wrong', text: "That's not a Stash code." };
  if (s === 429) return { icon: 'wrong', text: 'Too many tries. Wait a while, then try again.' };
  return { icon: 'offline', text: (e as Error)?.message || 'Something went wrong.' };
}

/** Shown once on a first launch with nothing saved and no library, and from the popover's Connect. */
export function shouldWelcome(pairing: Pairing, empty: boolean) {
  return pairing.state === 'unpaired' && empty && pref.get('welcomed', '0') !== '1';
}

export function Connect({ onClose, onHow, closable }: { onClose: () => void; onHow: () => void; closable?: boolean }) {
  const c = useColors();
  const [step, setStep] = useState<Step>('ask');
  const [server, setServer] = useState<string | null>(null);
  const [typedServer, setTypedServer] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<Fail>(null);
  const [shake, setShake] = useState(0);
  const [other, setOther] = useState<Device | null>(null);
  const [recovery, setRecovery] = useState<string | null>(null);
  const done = () => { pref.set('welcomed', '1'); onClose(); };
  const base = server ?? defaultLibrary();
  const need = step === 'recovery' ? 16 : 8;

  const connect = () => {
    setBusy(true);
    setFail(null);
    claimCode(base, code, DEVICE_NAME).then(() => {
      setStep('connected');
      syncNow();
      listDevices().then((d) => setOther(d.filter((x) => !x.current).sort((a, b) => b.lastSeen - a.lastSeen)[0] ?? null)).catch(() => {});
    }).catch((e) => {
      const f = failOf(e);
      setFail(f);
      if (f?.icon === 'expired') setCode('');
      if (f?.icon === 'wrong') setShake((n) => n + 1);
    }).finally(() => setBusy(false));
  };
  // "No, start fresh": a new library with this device as its first, as on the phone (sync CONTRACT.md, pairing v2).
  // Only when the library can't be reached does it start unsynced; anything it refused shows under the choices.
  const startFresh = () => {
    setBusy(true);
    setFail(null);
    connectFirstDevice(DEVICE_NAME).then((r) => { syncNow(); if (r) { setRecovery(r); setStep('saved'); } else done(); }).catch((e) => {
      if (e instanceof SyncError && e.status === 0) done();
      else setFail(failOf(e));
    }).finally(() => setBusy(false));
  };
  // Own server: the first device starts the library there; any later one joins it with a code.
  const useServer = () => {
    setBusy(true);
    setFail(null);
    createLibrary(typedServer.trim(), DEVICE_NAME).then((r) => { syncNow(); if (r) { setRecovery(r); setStep('saved'); } else done(); }).catch((e) => {
      if (e instanceof SyncError && e.status === 409) { setServer(typedServer.trim()); setStep('code'); return; }
      setFail(failOf(e));
    }).finally(() => setBusy(false));
  };

  return (
    <div className="onboard" role="dialog" aria-modal="true" aria-label="Connect Stash">
      <div className="onboard-top" data-tauri-drag-region>
        {step === 'code' || step === 'server' || step === 'recovery' ? <button className="btn btn-quiet press back" onClick={() => { setFail(null); setCode(''); setStep(step === 'recovery' ? 'code' : 'ask'); }}><ArrowLeft size={16} color={c.textSecondary} strokeWidth={1.75} />Back</button> : null}
        {step === 'ask' && closable ? <button className="btn btn-quiet press back" onClick={onClose}><X size={16} color={c.textSecondary} strokeWidth={1.75} />Close</button> : null}
      </div>
      {step === 'ask' ? (
        <div className="onboard-col" key="ask">
          <Demo />
          <div className="onboard-q">Do you already use Stash on another device?</div>
          <div className="choices">
            <button className="choice press" onClick={() => setStep('code')}><Link size={16} color={c.textPrimary} strokeWidth={1.75} /><span className="grow">Yes, connect it</span><ChevronRight size={16} color={c.textSecondary} strokeWidth={1.75} /></button>
            <button className="choice press" disabled={busy} onClick={startFresh}><Plus size={16} color={c.textPrimary} strokeWidth={1.75} /><span className="grow">No, start fresh</span><ChevronRight size={16} color={c.textSecondary} strokeWidth={1.75} /></button>
          </div>
          {fail ? <FailLine fail={fail} /> : null}
          <button className="btn btn-quiet press small" onClick={() => setStep('server')}>Use your own server</button>
        </div>
      ) : step === 'server' ? (
        <div className="onboard-col narrow" key="server">
          <div className="onboard-q">Your own server</div>
          <label className="section"><span className="label strong">Server address</span>
            <input className="field" autoFocus value={typedServer} placeholder="https://" onChange={(e) => setTypedServer(e.target.value)} spellCheck={false} autoCapitalize="off"
              onKeyDown={(e) => { if (e.key === 'Enter' && typedServer.trim()) useServer(); }} />
          </label>
          {fail ? <FailLine fail={fail} /> : null}
          <button className="btn btn-primary press wide" disabled={busy || !typedServer.trim()} onClick={useServer}>Continue</button>
        </div>
      ) : step === 'code' || step === 'recovery' ? (
        <div className="onboard-col narrow" key={step}>
          <div className="onboard-q">{step === 'code' ? 'Type the code' : 'Recovery code'}</div>
          {step === 'code' ? <span className="hint">Open Stash on your phone → Add a device</span> : null}
          <CodeInput length={need} value={code} onChange={(v) => { setCode(v); if (fail?.icon !== 'offline') setFail(null); }} error={fail?.icon === 'wrong'} shake={shake} onEnter={() => code.length === need && connect()} />
          {fail ? <FailLine fail={fail} /> : null}
          {fail?.icon === 'offline'
            ? <button className="btn btn-primary press wide" disabled={busy} onClick={connect}>Try again</button>
            : <button className="btn btn-primary press wide" disabled={busy || code.length !== need} onClick={connect}>Connect</button>}
          {step === 'code' ? (
            <>
              <button className="btn btn-quiet press small" onClick={onHow}><CirclePlay size={16} color={c.textSecondary} strokeWidth={1.75} />How do I connect?</button>
              <button className="btn btn-quiet press small" onClick={() => { setFail(null); setCode(''); setStep('recovery'); }}><KeyRound size={16} color={c.textSecondary} strokeWidth={1.75} />Use a recovery code</button>
            </>
          ) : null}
        </div>
      ) : step === 'saved' && recovery ? (
        <RecoveryDialog code={recovery} onClose={done} />
      ) : (
        <Connected other={other} onDone={done} />
      )}
    </div>
  );
}

function FailLine({ fail }: { fail: NonNullable<Fail> }) {
  const c = useColors();
  const Icon = fail.icon === 'expired' ? TimerOff : fail.icon === 'wrong' ? CircleX : NoAnswerIcon;
  return <div className="fail" role="alert"><Icon size={16} color={fail.icon === 'wrong' ? c.danger : c.textPrimary} strokeWidth={1.75} />{fail.text}</div>;
}

/** Eight boxes in two groups of four (DESIGN.md Pairing code), with one real input over them. Sixteen
 *  (a recovery code) are two rows of the same. */
function CodeInput({ value, onChange, error, shake, onEnter, length = 8 }: { value: string; onChange: (v: string) => void; error: boolean; shake: number; onEnter: () => void; length?: 8 | 16 }) {
  const [focus, setFocus] = useState(true);
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!shake || !row.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    row.current.animate([0, -4, 4, -4, 4, -4, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 300, easing: 'cubic-bezier(0.77, 0, 0.175, 1)' });
  }, [shake]);
  const box = (i: number) => <span key={i} className="cbox" data-on={focus && i === Math.min(value.length, length - 1) ? true : undefined}>{value[i] ?? ''}</span>;
  return (
    <div ref={row} className="code-input" data-error={error || undefined} data-rows={length / 8}>
      {Array.from({ length: length / 8 }, (_, r) => (
        <span key={r} className="crow">
          <span className="cgroup">{[0, 1, 2, 3].map((i) => box(r * 8 + i))}</span>
          <span className="cgroup">{[4, 5, 6, 7].map((i) => box(r * 8 + i))}</span>
        </span>
      ))}
      <input autoFocus value={value} aria-label={`Code, ${length} characters`} autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false}
        onChange={(e) => onChange(normalizeCode(e.target.value, length))} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
        onKeyDown={(e) => { if (e.key === 'Enter') onEnter(); }} />
    </div>
  );
}

/** D22b: the tick, the device it joined through, saves arriving. */
function Connected({ other, onDone }: { other: Device | null; onDone: () => void }) {
  const c = useColors();
  const counts = useLive(libraryCounts);
  const items = useLive(() => allItems().filter((i: Item) => i.media).slice(0, 4));
  return (
    <div className="onboard-col" key="connected">
      <Tick />
      <div className="onboard-q">Connected</div>
      {other ? <span className="dev-chip"><KindIcon kind={other.kind} color={c.textSecondary} />{other.name}</span> : null}
      <span className="label tnum count"><CloudDownload size={14} color={c.textSecondary} strokeWidth={1.75} />{counts.items} {counts.items === 1 ? 'save' : 'saves'}</span>
      <button className="btn btn-primary press wide" onClick={onDone}>Done</button>
      <div className="arriving" aria-hidden>
        {items.map((i, n) => <span key={i.id} style={{ animationDelay: `${n * 60}ms` }}><img src={shown(i).media ?? undefined} alt="" /></span>)}
      </div>
    </div>
  );
}

