// Every download is a GitHub Release asset under a fixed name (.github/workflows/release.yml), so the
// links work before any version is known. Version and sizes come from the Releases API at runtime;
// with no release yet or no network, they stay hidden and the links still point at /latest. The list
// endpoint (not /releases/latest) answers 200 with [] before the first release, so no console 404.
import { useEffect, useState } from 'react'

export const REPO = 'https://github.com/bernardyamoah/stash'
export const RELEASES = `${REPO}/releases`
export const WORKER_SETUP = `${REPO}/blob/HEAD/worker/README.md`

export const ASSETS = {
  mac: 'Stash-mac-arm64.dmg',
  msi: 'Stash-windows-x64.msi',
  exe: 'Stash-windows-x64-setup.exe',
  apk: 'Stash-android.apk',
  zip: 'Stash-extension.zip',
} as const
export type AssetKey = keyof typeof ASSETS

export const assetUrl = (k: AssetKey) => `${RELEASES}/latest/download/${ASSETS[k]}`

/** downloads: every asset of every release, GitHub's own count (the README badges read the same). */
export type Release = { version: string; url: string; sizes: Partial<Record<AssetKey, number>>; downloads: number }

let cached: Promise<Release | null> | null = null
function load(): Promise<Release | null> {
  cached ??= fetch('https://api.github.com/repos/bernardyamoah/stash/releases?per_page=100', { headers: { Accept: 'application/vnd.github+json' } })
    .then((r) => (r.ok ? r.json() : []))
    .then((list: { tag_name?: string; html_url?: string; draft?: boolean; prerelease?: boolean; assets?: { name: string; size: number; download_count?: number }[] }[]) => {
      const j = list.find((r) => !r.draft && !r.prerelease)
      if (!j?.tag_name) return null
      const sizes: Release['sizes'] = {}
      for (const [k, name] of Object.entries(ASSETS) as [AssetKey, string][]) {
        const a = j.assets?.find((x) => x.name === name)
        if (a) sizes[k] = a.size
      }
      const downloads = list.reduce((n, r) => n + (r.assets ?? []).reduce((m, a) => m + (a.download_count ?? 0), 0), 0)
      return { version: j.tag_name.replace(/^v/, ''), url: j.html_url ?? `${RELEASES}/latest`, sizes, downloads }
    })
    .catch(() => null)
  return cached
}

export function useRelease() {
  const [release, setRelease] = useState<Release | null>(null)
  useEffect(() => { let live = true; load().then((r) => live && setRelease(r)); return () => { live = false } }, [])
  return release
}

/** "48 MB", "212 KB" (decimal units, as Finder and Explorer show them). */
export const size = (bytes?: number) =>
  bytes == null ? '' : bytes >= 1e6 ? `${Math.round(bytes / 1e6)} MB` : `${Math.max(1, Math.round(bytes / 1e3))} KB`

export type Platform = 'mac' | 'windows' | 'android'

/** The visitor's platform, read after hydration so the prerendered page (Mac) matches the first render. */
export function usePlatform(): Platform {
  const [p, setP] = useState<Platform>('mac')
  useEffect(() => {
    const ua = navigator.userAgent
    setP(/Android/i.test(ua) ? 'android' : /Windows/i.test(ua) ? 'windows' : 'mac')
  }, [])
  return p
}
