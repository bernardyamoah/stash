#!/usr/bin/env node
// One version for every part of Stash. `node scripts/version.mjs 0.4.2` sets it in the phone app
// (and bumps its Android versionCode), the extension, the Mac/Windows app and the website.
// `node scripts/version.mjs --check v0.4.2` fails when any part disagrees (used by the release workflow).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const json = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const save = (p, v) => writeFileSync(join(root, p), JSON.stringify(v, null, 2) + '\n');
const JSON_FILES = ['extension/manifest.json', 'extension/package.json', 'desktop/package.json', 'desktop/src-tauri/tauri.conf.json', 'site/package.json'];
const CARGO = 'desktop/src-tauri/Cargo.toml';

function current() {
  const found = { 'app/app.json': json('app/app.json').expo.version };
  for (const f of JSON_FILES) found[f] = json(f).version;
  found[CARGO] = readFileSync(join(root, CARGO), 'utf8').match(/^version\s*=\s*"([^"]+)"/m)?.[1];
  return found;
}

const [arg, value] = process.argv.slice(2);
if (arg === '--check') {
  const want = (value ?? '').replace(/^v/, '');
  const bad = Object.entries(current()).filter(([, v]) => v !== want);
  if (bad.length) {
    console.error(`Version ${want} expected; these differ:\n` + bad.map(([f, v]) => `  ${f}: ${v}`).join('\n'));
    process.exit(1);
  }
  console.log(`All parts are at ${want}.`);
} else if (/^\d+\.\d+\.\d+$/.test(arg ?? '')) {
  const app = json('app/app.json');
  app.expo.version = arg;
  app.expo.android.versionCode = (app.expo.android.versionCode ?? 0) + 1;
  save('app/app.json', app);
  // Swap the string in place so hand-formatted files (the extension manifest) keep their layout.
  for (const f of JSON_FILES) writeFileSync(join(root, f), readFileSync(join(root, f), 'utf8').replace(/"version":\s*"[^"]+"/, `"version": "${arg}"`));
  const cargo = readFileSync(join(root, CARGO), 'utf8').replace(/^version\s*=\s*"[^"]+"/m, `version = "${arg}"`);
  writeFileSync(join(root, CARGO), cargo);
  // Keep the lockfile's own entry in step, so a --locked build doesn't fail.
  const lockPath = join(root, 'desktop/src-tauri/Cargo.lock');
  writeFileSync(lockPath, readFileSync(lockPath, 'utf8').replace(/(name = "stash-desktop"\nversion = )"[^"]+"/, `$1"${arg}"`));
  console.log(`Set ${arg} everywhere (Android versionCode ${app.expo.android.versionCode}). Commit, then tag v${arg}.`);
} else {
  console.log(Object.entries(current()).map(([f, v]) => `${v}\t${f}`).join('\n'));
  console.log('\nUsage: node scripts/version.mjs <x.y.z> | --check v<x.y.z>');
}
