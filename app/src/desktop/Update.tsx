// C · Footer button in stash.pen "Update variants · Mac" (picked 30 Nov 2026, replacing A's Settings row):
// while a newer release exists, a button with a dot sits above sync in the rail. It opens a popover like the
// devices one: the new version, the installed one, then Install and relaunch. The shell downloads the dmg,
// checks its SHA-256, swaps Stash.app in place and relaunches; if that fails (dev build, read-only folder)
// the dmg opens in the browser.
import { CircleArrowDown, LaptopMinimal, RefreshCw } from 'lucide-react-native';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useColors } from '../theme';
import type { Update } from '../update/release';
import { setUpdateProgress, useUpdate } from '../update/store';
import { invoke, listen, openUrl } from './tauri';
import { toast } from './toast';
import { IconButton } from './ui';

export const DMG = 'Stash-mac-arm64.dmg';

function install(update: Update) {
  setUpdateProgress(0);
  const off = listen<[number, number]>('update-progress', ([done, total]) => setUpdateProgress(done / (total || update.size)));
  invoke('install_update', { url: update.url, sha256: update.sha256 }).catch((e) => {
    off();
    setUpdateProgress(null);
    toast(typeof e === 'string' ? e : (e instanceof Error && e.message) || 'Something went wrong', { error: true });
    openUrl(update.url);
  });
}

/** The rail button, shown only while an update waits. */
export function UpdateButton() {
  const c = useColors();
  const { update } = useUpdate();
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  if (!update) return null;
  return (
    <>
      <span data-update-trigger style={{ display: 'contents' }}>
        <IconButton side="right" label={`Stash ${update.version}`} pressed={!!anchor} onClick={(e) => setAnchor(anchor ? null : e.currentTarget.getBoundingClientRect())}>
          <CircleArrowDown size={20} color={c.textPrimary} strokeWidth={1.75} />
          {anchor ? null : <span className="dot rail-dot" style={{ background: c.accent }} />}
        </IconButton>
      </span>
      {anchor ? <UpdatePopover anchor={anchor} update={update} onClose={() => setAnchor(null)} /> : null}
    </>
  );
}

function UpdatePopover({ anchor, update, onClose }: { anchor: DOMRect; update: Update; onClose: () => void }) {
  const c = useColors();
  const { progress, installed } = useUpdate();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const down = (e: PointerEvent) => { const t = e.target as Element; if (!ref.current?.contains(t) && !t.closest?.('[data-update-trigger]')) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    addEventListener('pointerdown', down, true);
    addEventListener('keydown', key, true);
    return () => { removeEventListener('pointerdown', down, true); removeEventListener('keydown', key, true); };
  }, [onClose]);
  useLayoutEffect(() => { ref.current?.querySelector<HTMLButtonElement>('button.dev-row')?.focus({ preventScroll: true }); }, []);
  const icon = (I: typeof RefreshCw) => <I size={16} color={c.textSecondary} strokeWidth={1.75} />;
  return (
    <div ref={ref} role="dialog" aria-label="Update" className="pop devpop" style={{ left: Math.max(8, anchor.left - 6), bottom: innerHeight - anchor.top + 8, transformOrigin: 'bottom left' }}>
      <div className="dev-row static">{icon(CircleArrowDown)}<span className="grow">Stash {update.version}</span><span className="label">New</span></div>
      <div className="menu-sep" />
      <div className="dev-row static">{icon(LaptopMinimal)}<span className="grow">Installed</span><span className="label">{installed}</span></div>
      <div className="menu-sep" />
      {progress === null ? (
        <button className="dev-row install" onClick={() => install(update)}>{icon(RefreshCw)}<span className="grow">Install and relaunch</span></button>
      ) : (
        <div className="dev-row static installing" aria-live="polite">
          <span className="dev-line">{icon(RefreshCw)}<span className="grow">{progress >= 1 ? 'Relaunching' : 'Downloading'}</span>{progress < 1 ? <span className="label tnum">{Math.round(progress * 100)}%</span> : null}</span>
          {progress < 1 ? <span className="ubar"><i style={{ transform: `scaleX(${progress})` }} /></span> : null}
        </div>
      )}
    </div>
  );
}
