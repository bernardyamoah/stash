// D09 settings. Adding and connecting devices is Pairing v2 (Devices.tsx); Join below is kept for
// stash://pair links, which carry their own library address. Sync comes from src/sync's exports only.
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, KeyRound, Laptop, type LucideIcon, QrCode, Unplug } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { CodeBoxes, ago } from '../settings/Pairing';
import { KIND_ICON } from '../settings/PairKit';
import { ABOUT_LINKS } from '../settings/links';
import { libraryCounts, setPref, usePref } from '../settings/prefs';
import { claimCode, createLibrary, forgetDevice, listDevices, newRecoveryCode, recoveryMade, typedUrl, unpair, usePairing } from '../sync';
import { type ThemeChoice, setThemeChoice, themeChoice, useColors } from '../theme';
import { toast } from './toast';
import { pref, useLive } from './data';
import { DEVICE_NAME, RecoveryDialog, defaultLibrary } from './Devices';
import { invoke, listen, openUrl, tauri } from './tauri';
import { Dialog, Mark, Toggle } from './ui';
import { setUpdateProgress, useUpdate } from '../update/store';

const message = (e: unknown) => (e instanceof Error && e.message) || 'Something went wrong';
/** The web build runs in a browser, not on "this Mac". */
const HERE = tauri ? 'this Mac' : 'this browser';

export const capturePrefs = () => ({ on: pref.get('capture', '1') === '1', linksOnly: pref.get('linksOnly', '0') === '1' });
export function setCapture(next: { on: boolean; linksOnly: boolean }) {
  pref.set('capture', next.on ? '1' : '0');
  pref.set('linksOnly', next.linksOnly ? '1' : '0');
  invoke('set_capture', next);
}

// Save new screenshots: off until turned on, since it needs macOS file access to the folder.
type ShotFolder = { path: string; error: string | null };
export const shotsOn = () => pref.get('screenshots', '0') === '1';
function setShots(on: boolean) {
  pref.set('screenshots', on ? '1' : '0');
  return invoke<ShotFolder>('set_screenshots', { on });
}

const THEMES: { value: ThemeChoice; label: string }[] = [{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'auto', label: 'Auto' }];

export function Settings({ onTrash, onPair, onConnect, onDemo }: { onTrash: () => void; onPair: () => void; onConnect: () => void; onDemo: () => void }) {
  const c = useColors();
  const pairing = usePairing();
  const [capture, setCap] = useState(capturePrefs);
  const [theme, setTheme] = useState(themeChoice);
  const [devices, setDevices] = useState<Awaited<ReturnType<typeof listDevices>> | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [about, setAbout] = useState(false);
  const installed = useUpdate().installed;
  const paired = pairing.state === 'paired';
  const fileSaves = usePref('fileSaves');

  const [made, setMade] = useState<number | null | undefined>(undefined); // undefined: not known yet
  const [recovery, setRecovery] = useState<string | null>(null);
  const loadDevices = () => {
    if (!paired) return;
    listDevices().then(setDevices).catch(() => setDevices(null));
    recoveryMade().then(setMade).catch(() => {});
  };
  const newCode = () => newRecoveryCode().then((code) => { setRecovery(code); setMade(Date.now()); }).catch((e) => toast(message(e), { error: true }));
  useEffect(loadDevices, [paired]);
  const cap = (next: typeof capture) => { setCap(next); setCapture(next); };
  const [shots, setShotsOn] = useState(shotsOn);
  const [folder, setFolder] = useState<ShotFolder | null>(null);
  // Only asks for the folder while on: reading it is what brings up the macOS access prompt.
  useEffect(() => { if (shots) setShots(true).then(setFolder); }, []);
  const shot = (on: boolean) => { setShotsOn(on); setFolder(null); setShots(on).then((f) => on && setFolder(f)); };

  if (about) return <About onBack={() => setAbout(false)} />;

  return (
    <div className="scroll">
      <div className="settings">
        <div className="display">Settings</div>
        <UpdateGroup />

        <Group label="Clipboard">
          <Row title="Save what I copy">
            <Toggle label="Save what I copy" on={capture.on} onChange={(on) => cap({ ...capture, on })} />
          </Row>
          <Row title="Only links and images">
            <Toggle label="Only links and images" on={capture.linksOnly} onChange={(linksOnly) => cap({ ...capture, linksOnly })} />
          </Row>
          {tauri ? (
            <Row title="Save new screenshots" sub={folder?.error ? <span style={{ color: c.danger }}>{folder.error}</span> : folder?.path}>
              <Toggle label="Save new screenshots" on={shots} onChange={shot} />
            </Row>
          ) : null}
        </Group>

        {paired ? (
          <Group label="Saving">
            <Row title="File new saves into boards">
              <Toggle label="File new saves into boards" on={fileSaves} onChange={(on) => setPref('fileSaves', on)} />
            </Row>
          </Group>
        ) : null}

        <Group label="Shortcut">
          <Row title="Open Stash from the menu bar"><Keys keys={['⌥', '⇧', 'Space']} /></Row>
        </Group>

        {tauri ? (
          <Group label="Floating frames">
            <Row title="Show or hide all"><Keys keys={['⌃', '⌥', '⌘', 'F']} /></Row>
            <Row title="Lock the one under the pointer"><Keys keys={['⌃', '⌥', '⌘', 'L']} /></Row>
            <Row title="How floating works"><button className="btn btn-quiet press" onClick={onDemo}>Play</button></Row>
          </Group>
        ) : null}

        <Group label="Appearance">
          <Row title="Theme">
            <span className="seg" role="radiogroup" aria-label="Theme">
              {THEMES.map((o) => (
                <button key={o.value} role="radio" aria-checked={o.value === theme} onClick={() => { setTheme(o.value); setThemeChoice(o.value); }}
                  style={{ width: 'auto', padding: '0 10px', font: '13px/16px SchibstedGrotesk-450', color: o.value === theme ? c.textPrimary : c.textSecondary }}>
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
                <Row key={d.id} icon={KIND_ICON[d.kind] ?? Laptop} title={d.name} sub={d.current ? (tauri ? 'This computer' : 'This browser') : ago(d.lastSeen)}>
                  {d.current ? null : <button className="btn btn-quiet press" onClick={() => forgetDevice(d.id).then(loadDevices).catch((e) => toast(message(e), { error: true }))}>Forget</button>}
                </Row>
              ))}
              {made !== undefined ? (
                <Row icon={KeyRound} title="Recovery code" sub={made ? `Made ${new Date(made).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : 'None'}>
                  <button className="btn btn-quiet press" onClick={newCode}>New code</button>
                </Row>
              ) : null}
              <Row icon={QrCode} strong title="Add a device">
                <button className="btn btn-primary press" onClick={onPair}>Show code</button>
              </Row>
              <Row icon={Unplug} title={`Disconnect ${HERE}`}>
                <button className="btn btn-danger press" onClick={() => setLeaving(true)}>Disconnect</button>
              </Row>
            </>
          ) : (
            <Row title="Connect a device">
              <button className="btn btn-primary press" onClick={onConnect}>Connect</button>
            </Row>
          )}
        </Group>

        <Group label="Library">
          <Row title="Trash" sub="Kept 30 days"><button className="btn btn-quiet press" onClick={onTrash}>Open</button></Row>
        </Group>
        <div className="group">
          <button className="srow linkrow" onClick={() => setAbout(true)}>
            <span className="grow strong" style={{ fontSize: 14 }}>About Stash</span>
            <span className="label" style={{ fontSize: 14 }}>{installed}</span>
            <ChevronRight size={16} color={c.textSecondary} strokeWidth={1.75} />
          </button>
        </div>
      </div>
      {leaving ? (
        <Dialog title={`Disconnect ${HERE}?`} onClose={() => setLeaving(false)} actions={<>
          <button className="btn btn-quiet press" onClick={() => setLeaving(false)}>Cancel</button>
          <button className="btn btn-primary press" onClick={() => unpair().then(() => setLeaving(false)).catch((e) => toast(message(e), { error: true }))}>Disconnect</button>
        </>}>
          <span className="label" style={{ fontSize: 14, lineHeight: '20px' }}>Everything saved stays on {HERE}. Your other devices keep syncing without it.</span>
        </Dialog>
      ) : null}
      {recovery ? <RecoveryDialog code={recovery} onClose={() => setRecovery(null)} /> : null}
    </div>
  );
}

/** D10 About (stash.pen "About · Mac", A · Centred stack), opened from the last Settings row. */
function About({ onBack }: { onBack: () => void }) {
  const c = useColors();
  const pairing = usePairing();
  const counts = useLive(libraryCounts);
  const { update, installed, checked } = useUpdate();
  const value = (v: React.ReactNode) => <span className="label" style={{ fontSize: 14 }}>{v}</span>;
  return (
    <div className="scroll">
      <div className="settings">
        <button className="backlink" onClick={onBack}><ChevronLeft size={16} color="currentColor" strokeWidth={1.75} />Settings</button>
        <div className="about-hero">
          <Mark size={96} />
          <span className="display" style={{ marginTop: 12 }}>Stash</span>
          <span className="label" style={{ fontSize: 13 }}>Version {installed}</span>
          {tauri && checked && !update ? <span className="uptodate"><Check size={14} color={c.success} strokeWidth={2} />Up to date</span> : null}
        </div>
        <UpdateGroup />
        <Group label="Library">
          <Row title="Saves">{value(counts.items.toLocaleString())}</Row>
          <Row title="Boards">{value(counts.boards.toLocaleString())}</Row>
          {pairing.state === 'paired' ? (
            <Row title="Last sync">
              <span className="dot" style={{ width: 8, height: 8, borderRadius: 4, background: pairing.error ? c.danger : c.success }} />
              {value(pairing.error ? 'Not synced' : pairing.lastSync ? ago(pairing.lastSync) : 'Syncing')}
            </Row>
          ) : null}
        </Group>
        <Group label="Links">
          {ABOUT_LINKS.map(({ title, value: v, url }) => (
            <button key={title} className="srow linkrow" onClick={() => openUrl(url)}>
              <span className="grow strong" style={{ fontSize: 14 }}>{title}</span>
              {v ? value(v) : null}
              <ArrowUpRight size={16} color={c.textSecondary} strokeWidth={1.75} />
            </button>
          ))}
        </Group>
      </div>
    </div>
  );
}

export const DMG = 'Stash-mac-arm64.dmg';

/** A2/A3 in stash.pen "Update variants · Mac": the shell downloads the dmg, checks its SHA-256, swaps
 *  Stash.app in place and relaunches. If that fails (dev build, read-only folder) the dmg opens in the browser. */
function UpdateGroup() {
  const { update, progress, installed } = useUpdate();
  if (!update) return null;
  const install = () => {
    setUpdateProgress(0);
    const off = listen<[number, number]>('update-progress', ([done, total]) => setUpdateProgress(done / (total || update.size)));
    invoke('install_update', { url: update.url, sha256: update.sha256 }).catch((e) => {
      off();
      setUpdateProgress(null);
      toast(typeof e === 'string' ? e : message(e), { error: true });
      openUrl(update.url);
    });
  };
  const status = progress === null ? `Installed ${installed}` : progress >= 1 ? 'Relaunching' : `Downloading · ${Math.round(progress * 100)}%`;
  return (
    <Group label="Update">
      <Row title={`Stash ${update.version}`} sub={<>{status}{progress !== null && progress < 1 ? <span className="ubar"><i style={{ transform: `scaleX(${progress})` }} /></span> : null}</>}>
        {progress === null ? <button className="btn btn-primary press" style={{ height: 32 }} onClick={install}>Install</button> : null}
      </Row>
    </Group>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}><span className="label strong">{label}</span><div className="group">{children}</div></section>;
}

/** A shortcut as keycaps, one per key. */
const Keys = ({ keys }: { keys: string[] }) => <span className="keys" aria-label={keys.join(' ')}>{keys.map((k) => <kbd key={k}>{k}</kbd>)}</span>;

/** D09: device rows lead with an 18px icon, secondary; the action row's is primary (`strong`). */
function Row({ title, sub, icon: Icon, strong, children }: { title: string; sub?: React.ReactNode; icon?: LucideIcon; strong?: boolean; children?: React.ReactNode }) {
  const c = useColors();
  return <div className="srow">{Icon ? <Icon size={16} color={strong ? c.textPrimary : c.textSecondary} strokeWidth={1.75} style={{ flexShrink: 0 }} /> : null}<span className="grow"><span className="strong" style={{ fontSize: 15 }}>{title}</span>{sub ? <span className="label" style={{ fontSize: 13 }}>{sub}</span> : null}</span>{children}</div>;
}

/** Join a library with a code from a paired device, or start one here. Also used by stash://pair links. */
export function Join({ onClose, url: givenUrl, code: givenCode }: { onClose: () => void; url?: string; code?: string }) {
  const [url, setUrl] = useState(() => givenUrl ?? (typedUrl() || defaultLibrary()));
  const [code, setCode] = useState(givenCode ?? '');
  const [busy, setBusy] = useState(false);
  const [recovery, setRecovery] = useState<string | null>(null);
  const run = (job: Promise<unknown>, done: string) => {
    setBusy(true);
    job.then((r) => { toast(done); if (typeof r === 'string') setRecovery(r); else onClose(); }).catch((e) => toast(message(e), { error: true })).finally(() => setBusy(false));
  };
  if (recovery) return <RecoveryDialog code={recovery} onClose={onClose} />;
  return (
    <Dialog title="Connect to your library" onClose={onClose} actions={<>
      <button className="btn btn-quiet press" disabled={busy || !url.trim()} onClick={() => run(createLibrary(url.trim(), DEVICE_NAME), 'Library started')}>Start a library here</button>
      <button className="btn btn-primary press" disabled={busy || code.length !== 8 || !url.trim()} onClick={() => run(claimCode(url.trim(), code, DEVICE_NAME), 'Paired')}>Join</button>
    </>}>
      <label className="section"><span className="label strong">Library address</span>
        <input className="field" value={url} onChange={(e) => setUrl(e.target.value)} spellCheck={false} autoCapitalize="off" />
      </label>
      <div className="section"><span className="label strong">Code from a paired device</span><CodeBoxes value={code} onChange={setCode} /></div>
    </Dialog>
  );
}
