// D09 settings and D15 pair a device. Pairing and sync come from src/sync (CONTRACT.md exports only);
// the code boxes and the sync line are the phone's (settings/Pairing.tsx).
import qrcode from 'qrcode-generator';
import { useEffect, useMemo, useState } from 'react';
import { plural } from '../organise/data';
import { CodeBoxes, ago, syncLine } from '../settings/Pairing';
import { libraryCounts } from '../settings/prefs';
import { claimCode, createLibrary, forgetDevice, listDevices, makePairCode, typedUrl, unpair, usePairing } from '../sync';
import { type ThemeChoice, setThemeChoice, themeChoice, useColors } from '../theme';
import { toast } from './toast';
import { pref, useLive } from './data';
import { invoke } from './tauri';
import { Dialog, Toggle } from './ui';

export const DEVICE_NAME = 'Mac';
const message = (e: unknown) => (e instanceof Error && e.message) || 'Something went wrong';

export const capturePrefs = () => ({ on: pref.get('capture', '1') === '1', linksOnly: pref.get('linksOnly', '0') === '1' });
export function setCapture(next: { on: boolean; linksOnly: boolean }) {
  pref.set('capture', next.on ? '1' : '0');
  pref.set('linksOnly', next.linksOnly ? '1' : '0');
  invoke('set_capture', next);
}

const THEMES: { value: ThemeChoice; label: string }[] = [{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'auto', label: 'Auto' }];

export function Settings({ onTrash, pairOpen, setPairOpen }: { onTrash: () => void; pairOpen: boolean; setPairOpen: (on: boolean) => void }) {
  const c = useColors();
  const pairing = usePairing();
  const counts = useLive(libraryCounts);
  const [capture, setCap] = useState(capturePrefs);
  const [theme, setTheme] = useState(themeChoice);
  const [devices, setDevices] = useState<Awaited<ReturnType<typeof listDevices>> | null>(null);
  const [joining, setJoining] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const paired = pairing.state === 'paired';

  const loadDevices = () => { if (paired) listDevices().then(setDevices).catch(() => setDevices(null)); };
  useEffect(loadDevices, [paired]);
  const cap = (next: typeof capture) => { setCap(next); setCapture(next); };

  return (
    <div className="scroll">
      <div className="settings">
        <div className="display">Settings</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="dot" style={{ width: 8, height: 8, borderRadius: 4, background: paired ? (pairing.error ? c.danger : c.success) : c.textTertiary }} />
          <span>{paired ? syncLine(pairing) : 'Not paired'}</span>
          <span className="label">· {plural(counts.items, 'save')} · {plural(counts.boards, 'board')}</span>
        </div>

        <Group label="Clipboard">
          <Row title="Save what I copy" sub="Links, text and images you copy land in Clipboard. Passwords are never kept.">
            <Toggle label="Save what I copy" on={capture.on} onChange={(on) => cap({ ...capture, on })} />
          </Row>
          <Row title="Only links and images" sub="Skip copied text.">
            <Toggle label="Only links and images" on={capture.linksOnly} onChange={(linksOnly) => cap({ ...capture, linksOnly })} />
          </Row>
        </Group>

        <Group label="Shortcut">
          <Row title="Open Stash from the menu bar" sub="Works from any app."><span className="kbd" style={{ fontSize: 13 }}>⌥ ⇧ Space</span></Row>
        </Group>

        <Group label="Appearance">
          <Row title="Theme">
            <span className="seg" role="radiogroup" aria-label="Theme">
              {THEMES.map((o) => (
                <button key={o.value} role="radio" aria-checked={o.value === theme} onClick={() => { setTheme(o.value); setThemeChoice(o.value); }}
                  style={{ width: 'auto', padding: '0 10px', font: '13px/16px SchibstedGrotesk-450', color: o.value === theme ? c.textPrimary : c.textSecondary, background: o.value === theme ? c.surface : 'transparent' }}>
                  {o.label}
                </button>
              ))}
            </span>
          </Row>
        </Group>

        <Group label="Devices">
          {paired ? (
            <>
              {(devices ?? []).map((d) => (
                <Row key={d.id} title={d.current ? `${d.name} (this Mac)` : d.name} sub={`${d.kind === 'phone' ? 'Phone' : 'Computer'} · seen ${ago(d.lastSeen)}`}>
                  {d.current ? null : <button className="btn btn-quiet press" style={{ height: 32 }} onClick={() => forgetDevice(d.id).then(loadDevices).catch((e) => toast(message(e), { error: true }))}>Forget</button>}
                </Row>
              ))}
              <Row title="Pair a phone" sub="Scan the code with Stash on the phone, or type it in the browser extension.">
                <button className="btn btn-primary press" onClick={() => setPairOpen(true)}>Show code</button>
              </Row>
              <Row title="Disconnect this Mac" sub="The library stays here; it stops syncing.">
                <button className="btn btn-danger press" style={{ height: 32 }} onClick={() => setLeaving(true)}>Disconnect</button>
              </Row>
            </>
          ) : (
            <Row title="Connect to your library" sub="Join with a code from a paired device, or start a library on this Mac.">
              <button className="btn btn-primary press" onClick={() => setJoining(true)}>Connect</button>
            </Row>
          )}
        </Group>

        <Group label="Library">
          <Row title="Trash" sub="Each item goes 30 days after you trash it."><button className="btn btn-quiet press" style={{ height: 32 }} onClick={onTrash}>Open</button></Row>
        </Group>
      </div>
      {pairOpen && paired ? <PairCode onClose={() => setPairOpen(false)} /> : null}
      {joining ? <Join onClose={() => setJoining(false)} /> : null}
      {leaving ? (
        <Dialog title="Disconnect this Mac?" onClose={() => setLeaving(false)} actions={<>
          <button className="btn btn-quiet press" onClick={() => setLeaving(false)}>Cancel</button>
          <button className="btn btn-primary press" onClick={() => unpair().then(() => setLeaving(false)).catch((e) => toast(message(e), { error: true }))}>Disconnect</button>
        </>}>
          <span className="label" style={{ fontSize: 14, lineHeight: '20px' }}>Everything saved stays on this Mac. Your other devices keep syncing without it.</span>
        </Dialog>
      ) : null}
    </div>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}><span className="label strong">{label}</span><div className="group">{children}</div></section>;
}

function Row({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return <div className="srow"><span className="grow"><span className="strong" style={{ fontSize: 15 }}>{title}</span>{sub ? <span className="label" style={{ fontSize: 13 }}>{sub}</span> : null}</span>{children}</div>;
}

/** D15: the QR the phone scans and the 8-character code the extension types. Ten minutes, single use. */
function PairCode({ onClose }: { onClose: () => void }) {
  const [code, setCode] = useState<{ code: string; expiresAt: number; qr: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const fresh = () => { setError(null); makePairCode().then(setCode).catch((e) => setError(message(e))); };
  useEffect(fresh, []);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const left = code ? Math.max(0, Math.round((code.expiresAt - now) / 1000)) : 0;
  const plain = code?.code.replace(/[^0-9A-Z]/gi, '').toUpperCase() ?? '';
  return (
    <Dialog title="Pair a device" onClose={onClose} actions={<button className="btn btn-primary press" onClick={onClose}>Done</button>}>
      {error ? <span className="label" style={{ fontSize: 14 }}>{error}</span> : code ? (
        <div style={{ display: 'flex', gap: 20, alignItems: 'center' }}>
          <QR text={code.qr} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <span className="label" style={{ fontSize: 14, lineHeight: '20px' }}>On the phone: Settings, Pair a device, scan. In the extension: type the code.</span>
            <CodeBoxes value={plain} />
            {left ? <span className="label tnum">Expires in {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
              : <button className="btn btn-quiet press" style={{ height: 32, padding: 0, alignSelf: 'flex-start' }} onClick={fresh}>New code</button>}
          </div>
        </div>
      ) : <span className="label">Getting a code…</span>}
    </Dialog>
  );
}

function QR({ text }: { text: string }) {
  const path = useMemo(() => {
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    const n = q.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) if (q.isDark(r, col)) d += `M${col} ${r}h1v1h-1z`;
    return { d, n };
  }, [text]);
  return <div className="qr" role="img" aria-label="Pairing QR code"><svg viewBox={`0 0 ${path.n} ${path.n}`} shapeRendering="crispEdges"><path d={path.d} fill="#0D0D12" /></svg></div>;
}

/** Join a library with a code from a paired device, or start one here. Also used by stash://pair links. */
export function Join({ onClose, url: givenUrl, code: givenCode }: { onClose: () => void; url?: string; code?: string }) {
  const [url, setUrl] = useState(givenUrl ?? (typedUrl() || 'http://localhost:8787'));
  const [code, setCode] = useState(givenCode ?? '');
  const [busy, setBusy] = useState(false);
  const run = (job: Promise<void>, done: string) => {
    setBusy(true);
    job.then(() => { toast(done); onClose(); }).catch((e) => toast(message(e), { error: true })).finally(() => setBusy(false));
  };
  return (
    <Dialog title="Connect to your library" onClose={onClose} actions={<>
      <button className="btn btn-quiet press" disabled={busy || !url.trim()} onClick={() => run(createLibrary(url.trim(), DEVICE_NAME), 'Library started on this Mac')}>Start a library here</button>
      <button className="btn btn-primary press" disabled={busy || code.length !== 8 || !url.trim()} onClick={() => run(claimCode(url.trim(), code, DEVICE_NAME), 'Paired')}>Join</button>
    </>}>
      <label className="section"><span className="label strong">Library address</span>
        <input className="field" value={url} onChange={(e) => setUrl(e.target.value)} spellCheck={false} autoCapitalize="off" />
      </label>
      <div className="section"><span className="label strong">Code from a paired device</span><CodeBoxes value={code} onChange={setCode} /></div>
    </Dialog>
  );
}
