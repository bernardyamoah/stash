// The newest GitHub Release against this build (stash.pen "Update variants", A · Settings row, picked
// 29 Nov 2026). Pure, so check-release.mjs runs it in Node.

export const LATEST_URL = 'https://api.github.com/repos/bernardyamoah/stash/releases/latest';
/** Every installer comes from here; the Mac shell refuses any other address too (install_update). */
export const DOWNLOADS = 'https://github.com/bernardyamoah/stash/releases/download/';

export type Update = { version: string; url: string; size: number; sha256: string | null };

/** Dotted numeric versions: 1 when a is newer, -1 when older, 0 when equal ("0.4.10" beats "0.4.9"). */
export function compareVersions(a: string, b: string) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

type Asset = { name?: unknown; browser_download_url?: unknown; size?: unknown; digest?: unknown };

/** The release's `asset` (this platform's installer) when the release is newer than `current`, else null. */
export function pickUpdate(release: unknown, asset: string, current: string): Update | null {
  const r = release as { tag_name?: unknown; draft?: unknown; prerelease?: unknown; assets?: unknown } | null;
  if (!r || typeof r.tag_name !== 'string' || r.draft || r.prerelease || !Array.isArray(r.assets)) return null;
  const version = r.tag_name.replace(/^v/, '');
  if (!/^\d+\.\d+\.\d+$/.test(version) || compareVersions(version, current) <= 0) return null;
  const a = (r.assets as Asset[]).find((x) => x?.name === asset);
  if (!a || typeof a.browser_download_url !== 'string' || !a.browser_download_url.startsWith(DOWNLOADS)) return null;
  const sha256 = typeof a.digest === 'string' && /^sha256:[0-9a-f]{64}$/.test(a.digest) ? a.digest.slice(7) : null;
  return { version, url: a.browser_download_url, size: Number(a.size) || 0, sha256 };
}
