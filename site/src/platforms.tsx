// The five ways to get Stash, shared by the landing's "Get Stash." table and /download.
import { Download, Globe } from 'lucide-react'
import type { ReactNode } from 'react'
import { Android, Apple, Chrome, Windows } from './marks'
import { type AssetKey, type Platform, assetUrl, size, usePlatform, useRelease } from './release'

export type Item = {
  id: 'mac' | 'windows' | 'android' | 'chrome' | 'web'
  name: string
  mark: (s: number) => ReactNode
  file: string
  extra?: string
  note: string
  steps: string[]
  buttons: { label: string; short?: string; asset?: AssetKey; href?: string }[]
  sizeOf?: AssetKey
}

export const PLATFORMS: Item[] = [
  {
    id: 'mac', name: 'Mac', mark: (s) => <Apple size={s} className="mark-ink" />, file: 'Apple silicon, .dmg',
    note: 'If your Mac blocks it the first time, open System Settings, Privacy & Security, then press Open Anyway.',
    steps: ['Open the .dmg and drag Stash into Applications.', 'If your Mac blocks it the first time, open System Settings, Privacy & Security, then press Open Anyway.'],
    buttons: [{ label: 'Download .dmg', asset: 'mac' }], sizeOf: 'mac',
  },
  {
    id: 'windows', name: 'Windows', mark: (s) => <Windows size={s * 0.86} />, file: 'Installer, .msi or .exe',
    note: 'Built by CI with each release.',
    steps: ['Run either installer. Both put the same app on your PC.'],
    buttons: [{ label: 'Download .msi', asset: 'msi' }, { label: 'Download .exe', short: '.exe', asset: 'exe' }], sizeOf: 'msi',
  },
  {
    id: 'android', name: 'Android', mark: (s) => <Android size={s} />, file: 'Phone app, .apk',
    note: 'Android asks to allow installs from this source. Allow it once.',
    steps: ['Open the file on your phone.', 'Android asks to allow installs from this source. Allow it once.'],
    buttons: [{ label: 'Download .apk', asset: 'apk' }], sizeOf: 'apk',
  },
  {
    id: 'chrome', name: 'Chrome extension', mark: (s) => <Chrome size={s} />, file: 'Unpacked, .zip', extra: 'Also works in Arc, Edge and Brave.',
    note: 'Unzip, open chrome://extensions, turn on Developer mode, then Load unpacked.',
    steps: ['Unzip it, then open chrome://extensions.', 'Turn on Developer mode, top right.', 'Click Load unpacked and pick the unzipped folder.'],
    buttons: [{ label: 'Download .zip', asset: 'zip' }], sizeOf: 'zip',
  },
  {
    id: 'web', name: 'Web app', mark: (s) => <Globe size={s} strokeWidth={1.5} className="mark-ink" />, file: 'stash.bernardyamoah.com/app',
    note: 'Runs in the browser. Pair it like any other device.',
    steps: [],
    buttons: [{ label: 'Open web app', href: '/app/' }],
  },
]

const mine = (id: Item['id'], p: Platform) => id === p

/** Landing: one row per platform. The visitor's own platform gets the ink button; the rest are outlined. */
export function PlatformTable({ platforms }: { platforms: Item[] }) {
  const release = useRelease()
  const platform = usePlatform()
  return (
    <div className="ptable" data-enter-group>
      {platforms.map((p) => (
        <div key={p.id} className="prow">
          <span className="prow-mark">{p.mark(24)}</span>
          <div className="prow-name"><b>{p.name}</b><span>{p.file}</span></div>
          <p className="prow-note">{p.note}</p>
          <div className="prow-ver tnum">{release && p.sizeOf ? <><span>{release.version}</span><span>{size(release.sizes[p.sizeOf])}</span></> : null}</div>
          <div className="prow-btns">
            {p.buttons.map((b, i) => (
              <a key={b.label} className={`btn ${mine(p.id, platform) && i === 0 ? 'btn-ink' : 'btn-line'}`} href={b.href ?? assetUrl(b.asset!)}>
                {p.buttons.length > 1 && i > 0 ? b.short : b.label}
              </a>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/** /download: the same platforms with their install steps. */
export function PlatformList() {
  const release = useRelease()
  const platform = usePlatform()
  return (
    <div className="plist" data-enter-group>
      {PLATFORMS.map((p) => (
        <section key={p.id} id={p.id} className="pitem" data-web={p.id === 'web' || undefined}>
          <div className="pitem-name">
            <span className="pitem-mark">{p.mark(36)}</span>
            <div><h2>{p.name}</h2>{p.id === 'web' ? null : <p>{p.file}{p.extra ? `. ${p.extra}` : ''}</p>}</div>
          </div>
          {p.id === 'web'
            ? <p className="pitem-web">Nothing to install. It runs at stash.bernardyamoah.com/app.</p>
            : <ol className="steps">{p.steps.map((s) => <li key={s}>{s}</li>)}</ol>}
          <div className="pitem-get">
            {p.sizeOf ? <span className="pitem-ver tnum">{release ? <>{release.version}<span>{size(release.sizes[p.sizeOf])}</span></> : null}</span> : null}
            <div className="prow-btns">
              {p.buttons.map((b, i) => (
                <a key={b.label} className={`btn ${mine(p.id, platform) && i === 0 ? 'btn-ink' : 'btn-line'}`} href={b.href ?? assetUrl(b.asset!)}>
                  {b.asset ? <Download size={16} strokeWidth={1.75} /> : null}{b.label}
                </a>
              ))}
            </div>
          </div>
        </section>
      ))}
    </div>
  )
}
