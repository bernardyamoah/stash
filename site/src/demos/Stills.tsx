// "Save from where you are" stills: text selection, the Quick Settings tile and the menu bar, plus the
// pairing dialog. Static, so they render with the page; the animated panels load in Capture.tsx.
import { CircleCheck, CircleDot, Clipboard, ClipboardCheck, EllipsisVertical, Flashlight, Moon, Quote, Search, Wifi, Bluetooth } from 'lucide-react'
import { Stagger } from '../marks'
import { QR_PATH, QR_SIZE } from './qr'

// ── Stills ─────────────────────────────────────────────────────────────────

export function TextSelectStill() {
  return (
    <div className="still still-select" aria-hidden>
      <p>Every setting you add is a question you ask the person using your product. Most of them will</p>
      <div className="sel-bar"><span>Copy</span><span>Share</span><span>Select all</span><span className="sel-save">Save to Stash</span><EllipsisVertical size={16} strokeWidth={1.75} /></div>
      <p className="sel">Good defaults beat good settings. Most people never open the preferences screen.</p>
      <p>So spend the time on the first run. Pick the option that works for nearly everyone, and keep the rest one tap away.</p>
      <p>A default is a decision you make once so that thousands of people don't have to.</p>
    </div>
  )
}

export function ClipboardTileStill() {
  const tiles: [React.ReactNode, string, string, boolean?][] = [
    [<Wifi size={20} strokeWidth={1.75} />, 'Internet', 'Home wifi'], [<Bluetooth size={20} strokeWidth={1.75} />, 'Bluetooth', 'Off'],
    [<Flashlight size={20} strokeWidth={1.75} />, 'Flashlight', 'Off'], [<Moon size={20} strokeWidth={1.75} />, 'Do not disturb', 'Off'],
    [<ClipboardCheck size={20} strokeWidth={1.75} />, 'Save clipboard', 'Saved · Link', true], [<CircleDot size={20} strokeWidth={1.75} />, 'Screen record', 'Start'],
  ]
  return (
    <div className="still still-qs" aria-hidden>
      <div className="qs-grid">
        {tiles.map(([icon, t, sub, on]) => <div key={t} className="qs-tile" data-on={on || undefined}>{icon}<div><b>{t}</b><span>{sub}</span></div></div>)}
      </div>
      <div className="qs-note"><span className="qs-mark"><Stagger size={34} /></span><div><b>Saved from clipboard</b><span>Link · dribbble.com/shots/2384117 · #dashboard</span></div></div>
    </div>
  )
}

export function MenuBarStill() {
  return (
    <div className="still still-tray" aria-hidden>
      <div className="menubar"><span className="mb-stash"><Stagger size={16} /></span><Wifi size={15} strokeWidth={1.75} /><Search size={15} strokeWidth={1.75} /></div>
      <div className="tray">
        <div className="tray-head"><span>Stash</span><Clipboard size={16} strokeWidth={1.75} /></div>
        <div className="tray-saved"><CircleCheck size={16} strokeWidth={1.75} /><div><b>Saved from clipboard</b><span>Image · dribbble.com · #dashboard</span></div><span className="undo">Undo</span></div>
        <div className="tray-row"><ClipboardCheck size={16} strokeWidth={1.75} /><div><b>Clipboard capture</b><span>Links and images · not in 1Password</span></div><span className="toggle" /></div>
        <div className="tray-search"><Search size={14} strokeWidth={1.75} />Search</div>
        <div className="tray-label">Last saved</div>
        <div className="tray-item"><img src="/img/dashboard.webp" alt="" /><div><b>Finance dashboard shot</b><span>Image · Dribbble · clipboard · 2m</span></div></div>
        <div className="tray-item"><span className="tray-quote"><Quote size={14} strokeWidth={1.75} /></span><div><b>Good defaults beat good settings…</b><span>Quote · rauno.me · 1h</span></div></div>
      </div>
    </div>
  )
}

/** The real "Pair a device" dialog (D15), with a fixed sample code. */
export function PairStill() {
  return (
    <div className="pair-dialog" aria-hidden>
      <div className="pair-title">Pair a device</div>
      <div className="pair-qr"><QR /><span className="pair-qr-mark"><Stagger size={30} /></span></div>
      <div className="pair-code">K7QM-8XPL</div>
      <p>Scan it with Stash on your phone, or type it into the browser extension.</p>
      <span className="pair-left">New code in 9:41</span>
      <span className="pair-done">Done</span>
    </div>
  )
}

// qr.ts holds a real pairing QR (level H, so the mark over its middle still scans), generated once.
const QR = () => <svg viewBox={`0 0 ${QR_SIZE} ${QR_SIZE}`} shapeRendering="crispEdges"><path d={QR_PATH} fill="currentColor" /></svg>
