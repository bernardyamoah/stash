// W04 "Get the apps" and W04b the extension's install dialog (stash.pen Website › Web app). Web build
// only: the Mac and Windows apps don't show it. Files are GitHub Release assets under fixed names
// (.github/workflows/release.yml); version and size come from the Releases API when there is one.
import { Code, Download, QrCode, Smartphone } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { useColors } from '../theme';
import { Mark, QR } from './Devices';
import { Dialog } from './ui';

const REPO = 'https://github.com/bernardyamoah/stash';
const ASSETS = { mac: 'Stash-mac-arm64.dmg', msi: 'Stash-windows-x64.msi', exe: 'Stash-windows-x64-setup.exe', apk: 'Stash-android.apk', zip: 'Stash-extension.zip' } as const;
type Asset = keyof typeof ASSETS;
const url = (a: Asset) => `${REPO}/releases/latest/download/${ASSETS[a]}`;

type Release = { version: string; sizes: Partial<Record<Asset, number>> };
let cached: Promise<Release | null> | null = null;
const loadRelease = () => (cached ??= fetch('https://api.github.com/repos/bernardyamoah/stash/releases?per_page=5')
  .then((r) => (r.ok ? r.json() : []))
  .then((list: { tag_name: string; draft: boolean; prerelease: boolean; assets: { name: string; size: number }[] }[]) => {
    const r = list.find((x) => !x.draft && !x.prerelease);
    if (!r) return null;
    const sizes: Release['sizes'] = {};
    for (const [k, name] of Object.entries(ASSETS) as [Asset, string][]) { const a = r.assets.find((x) => x.name === name); if (a) sizes[k] = a.size; }
    return { version: r.tag_name.replace(/^v/, ''), sizes };
  })
  .catch(() => null));
const mb = (b?: number) => (b == null ? '' : b >= 1e6 ? `${Math.round(b / 1e6)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);

const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
const mine: 'mac' | 'windows' | 'android' = /Android/i.test(ua) ? 'android' : /Windows/i.test(ua) ? 'windows' : 'mac';

// Real marks, inline (Simple Icons geometry; Microsoft's own Windows logo; Chrome in full colour).
const Apple = () => <svg width={24} height={24} viewBox="0 0 24 24" aria-hidden><path fill="var(--text-primary)" d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zm3.378-3.066c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" /></svg>;
const Windows = () => <svg width={21} height={21} viewBox="0 0 88 88" aria-hidden><path fill="#0078D4" d="M0 0h41.6v41.6H0zM46.4 0H88v41.6H46.4zM0 46.4h41.6V88H0zM46.4 46.4H88V88H46.4z" /></svg>;
const Android = () => <svg width={24} height={24} viewBox="0 0 24 24" aria-hidden><path fill="#3DDC84" d="M18.4395 5.5586c-.675 1.1664-1.352 2.3318-2.0274 3.498-.0366-.0155-.0742-.0286-.1113-.043-1.8249-.6957-3.484-.8-4.42-.787-1.8551.0185-3.3544.4643-4.2597.8203-.084-.1494-1.7526-3.021-2.0215-3.4864a1.1451 1.1451 0 0 0-.1406-.1914c-.3312-.364-.9054-.4859-1.379-.203-.475.282-.7136.9361-.3886 1.5019 1.9466 3.3696-.0966-.2158 1.9473 3.3593.0172.031-.4946.2642-1.3926 1.0177-1.3474 1.131-3.7941 3.727-4.2461 7.9452h24c-.119-1.1108-.3686-2.099-.7461-3.0683-.7438-1.9118-1.8435-3.2928-2.7402-4.1836a12.1048 12.1048 0 0 0-2.1309-1.6875c.6594-1.122 1.312-2.2559 1.9649-3.3848.2077-.3615.1886-.7956-.0079-1.1191a1.1001 1.1001 0 0 0-.8515-.5332c-.5225-.0536-.9392.3128-1.0488.5449zm-.0391 8.461c.3944.5926.324 1.3306-.1563 1.6503-.4799.3197-1.188.0985-1.582-.4941-.3944-.5927-.324-1.3307.1563-1.6504.4727-.315 1.1812-.1086 1.582.4941zm-11.1934-.4923c.4803.3197.5506 1.0577.1563 1.6504-.394.5926-1.1038.8138-1.584.4941-.48-.3197-.5503-1.0577-.1563-1.6504.4008-.6021 1.1087-.8106 1.584-.4941z" /></svg>;
export const Chrome = ({ size = 24 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
    <circle cx="12" cy="12" r="5.6" fill="#fff" />
    <path fill="#EA4335" d="M12 0C8.21 0 4.831 1.757 2.632 4.501l3.953 6.848a5.454 5.454 0 0 1 5.415-4.804h10.691A12 12 0 0 0 12 0z" />
    <path fill="#34A853" d="M1.931 5.47A11.943 11.943 0 0 0 0 12c0 6.012 4.42 10.991 10.189 11.864l3.953-6.847a5.45 5.45 0 0 1-6.865-2.29z" />
    <path fill="#FBBC04" d="M15.273 7.636a5.446 5.446 0 0 1 1.45 7.09l.002.001h-.002l-5.344 9.257c.206.01.413.016.621.016 6.627 0 12-5.373 12-12 0-1.54-.29-3.011-.818-4.364z" />
    <path fill="#4285F4" d="M12 16.364a4.364 4.364 0 1 1 0-8.728 4.364 4.364 0 0 1 0 8.728z" />
  </svg>
);
const GitHub = () => <svg width={16} height={16} viewBox="0 0 24 24" aria-hidden><path fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65S8.93 17.38 9 18v4M9 18c-4.51 2-5-2-7-2" /></svg>;

const STEPS = ['Unzip the file, then open chrome://extensions.', 'Turn on Developer mode, top right.', 'Click Load unpacked and pick the unzipped folder.'];

export function GetApps({ onPair }: { onPair: () => void }) {
  const c = useColors();
  const [release, setRelease] = useState<Release | null>(null);
  const [dialog, setDialog] = useState<'extension' | 'android' | null>(null);
  useEffect(() => { loadRelease().then(setRelease); }, []);
  const ver = (a: Asset) => (release ? `. ${release.version}, ${mb(release.sizes[a])}` : '');
  const btn = (a: Asset, label: string, first: boolean, platform?: typeof mine) => (
    <a className={`btn press ${first && platform === mine ? 'btn-primary' : 'btn-line'}`} href={url(a)}>{label}</a>
  );
  return (
    <div className="scroll">
      <div className="settings apps">
        <div className="display">Get the apps</div>
        <Group label="Apps">
          <Row mark={<Apple />} title="Mac" sub={`Apple silicon, .dmg${ver('mac')}`}>{btn('mac', 'Download', true, 'mac')}</Row>
          <Row mark={<Windows />} title="Windows" sub={`Installer, .msi or .exe${ver('msi')}`}>{btn('msi', '.msi', true, 'windows')}{btn('exe', '.exe', false)}</Row>
          <Row mark={<Android />} title="Android" sub={`Phone app, .apk${ver('apk')}`}>
            <button className="btn btn-line press" onClick={() => setDialog('android')}>Show QR code</button>{btn('apk', 'Download', true, 'android')}
          </Row>
          <Row mark={<Chrome />} title="Chrome extension" sub="Unpacked, .zip. Also Arc, Edge and Brave.">
            <button className="btn btn-quiet press" onClick={() => setDialog('extension')}>How to install</button>{btn('zip', 'Download', false)}
          </Row>
        </Group>
        <Group label="Devices">
          <Row mark={<QrCode size={22} color={c.textSecondary} strokeWidth={1.75} />} title="Add a device" sub="Scan or type the code in the new app">
            <button className="btn btn-line press" onClick={onPair}>Show code</button>
          </Row>
        </Group>
        <div className="apps-links">
          <a href={`${REPO}/releases`} target="_blank" rel="noreferrer"><GitHub />All releases on GitHub</a>
          <a href={REPO} target="_blank" rel="noreferrer"><Code size={16} color={c.textSecondary} strokeWidth={1.75} />Source code</a>
        </div>
      </div>
      {dialog === 'extension' ? (
        <Dialog title="Install the extension" icon={<Chrome size={28} />} onClose={() => setDialog(null)} actions={<>
          <button className="btn btn-quiet press" onClick={() => setDialog(null)}>Done</button>
          <a className="btn btn-primary press" href={url('zip')}>Download .zip</a>
        </>}>
          <ol className="install-steps">{STEPS.map((s, i) => <li key={s}><span className="num tnum">{i + 1}</span>{s}</li>)}</ol>
          <span className="label" style={{ fontSize: 14, lineHeight: '20px' }}>Then pair it with the 8-character code from Devices.</span>
        </Dialog>
      ) : dialog === 'android' ? (
        // W04c: the Add a device dialog's family; the QR is the one loud element.
        <Dialog title="Stash for Android" className="center add-device" onClose={() => setDialog(null)} actions={<>
          <a className="btn btn-quiet press how" href={url('apk')}><Download size={16} color={c.textSecondary} strokeWidth={1.75} />Download .apk</a>
          <span className="spacer" />
          <button className="btn btn-primary press" onClick={() => setDialog(null)}>Done</button>
        </>}>
          <div className="pair-body">
            <div className="qr big"><QR text={url('apk')} /><span className="qr-mark"><Mark size={26} /></span></div>
            <span className="label pair-rule">Scan with your phone's camera</span>
            {release ? (
              <span className="label tnum apk-meta"><Smartphone size={14} color={c.textSecondary} strokeWidth={1.75} />Version {release.version}{release.sizes.apk ? ` · ${mb(release.sizes.apk)}` : ''}</span>
            ) : null}
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}><span className="label strong">{label}</span><div className="group">{children}</div></section>;
}

function Row({ mark, title, sub, children }: { mark: ReactNode; title: string; sub: string; children: ReactNode }) {
  return (
    <div className="srow app-row">
      <span className="app-mark">{mark}</span>
      <span className="grow"><span className="strong" style={{ fontSize: 15 }}>{title}</span><span className="label" style={{ fontSize: 13 }}>{sub}</span></span>
      <span className="app-btns">{children}</span>
    </div>
  );
}
