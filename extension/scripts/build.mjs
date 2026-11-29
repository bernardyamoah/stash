// npm run build -> dist/, loadable from chrome://extensions with Load unpacked.
import { build, context } from 'esbuild';
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { icons } from './icons.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const watch = process.argv.includes('--watch');

await rm(dist, { recursive: true, force: true });
await mkdir(join(dist, 'icons'), { recursive: true });

for (const [size, bytes] of Object.entries(icons())) await writeFile(join(dist, 'icons', `${size}.png`), bytes);
await cp(join(root, 'manifest.json'), join(dist, 'manifest.json'));
for (const f of ['popup.html', 'options.html', 'stash.css']) await cp(join(root, 'src', f), join(dist, f));
await cp(join(root, 'fonts'), join(dist, 'fonts'), { recursive: true });

const options = {
  absWorkingDir: root,
  entryPoints: { background: 'src/background.ts', popup: 'src/popup.ts', options: 'src/options.ts', toast: 'src/toast.ts' },
  outdir: dist,
  bundle: true,
  format: 'iife', // toast.js is injected with scripting.executeScript, which takes classic scripts
  target: 'chrome120',
  loader: { '.css': 'text', '.woff2': 'base64' },
  minify: !watch,
  sourcemap: watch ? 'inline' : false,
  legalComments: 'eof',
  logLevel: 'info',
};

if (watch) {
  // shortcut: watch rebuilds the scripts only; rerun the build after editing HTML, CSS or fonts.
  await (await context(options)).watch();
} else {
  await build(options);
}
