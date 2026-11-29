// node --experimental-strip-types src/update/check-release.mjs
import assert from 'node:assert/strict';
import { compareVersions, pickUpdate } from './release.ts';

assert.equal(compareVersions('0.4.10', '0.4.9'), 1);
assert.equal(compareVersions('0.4.8', '0.4.8'), 0);
assert.equal(compareVersions('0.4.8', '0.5.0'), -1);
assert.equal(compareVersions('1.0', '1.0.0'), 0);

const digest = 'sha256:' + 'ab'.repeat(32);
const url = (v, name) => `https://github.com/bernardyamoah/stash/releases/download/v${v}/${name}`;
const release = (v, extra = {}) => ({
  tag_name: `v${v}`,
  draft: false,
  prerelease: false,
  assets: [
    { name: 'Stash-android.apk', browser_download_url: url(v, 'Stash-android.apk'), size: 47814630, digest },
    { name: 'Stash-mac-arm64.dmg', browser_download_url: url(v, 'Stash-mac-arm64.dmg'), size: 5620498 },
  ],
  ...extra,
});

assert.deepEqual(pickUpdate(release('0.4.9'), 'Stash-android.apk', '0.4.8'), {
  version: '0.4.9', url: url('0.4.9', 'Stash-android.apk'), size: 47814630, sha256: 'ab'.repeat(32),
});
assert.equal(pickUpdate(release('0.4.9'), 'Stash-mac-arm64.dmg', '0.4.8').sha256, null); // no digest: still offered
assert.equal(pickUpdate(release('0.4.8'), 'Stash-android.apk', '0.4.8'), null); // same version
assert.equal(pickUpdate(release('0.4.7'), 'Stash-android.apk', '0.4.8'), null); // older
assert.equal(pickUpdate(release('0.4.9'), 'Stash-windows-x64.msi', '0.4.8'), null); // no such asset
assert.equal(pickUpdate(release('0.4.9', { prerelease: true }), 'Stash-android.apk', '0.4.8'), null);
assert.equal(pickUpdate(release('0.4.9', { tag_name: 'nightly' }), 'Stash-android.apk', '0.4.8'), null);
assert.equal(pickUpdate({ message: 'API rate limit exceeded' }, 'Stash-android.apk', '0.4.8'), null);
assert.equal(pickUpdate(null, 'Stash-android.apk', '0.4.8'), null);
// An asset that points anywhere but this repo's releases is ignored.
const moved = release('0.4.9');
moved.assets[0].browser_download_url = 'https://example.com/Stash-android.apk';
assert.equal(pickUpdate(moved, 'Stash-android.apk', '0.4.8'), null);

console.log('check-release: ok');
