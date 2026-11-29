// Fills each built page's <div id="root"> with its server-rendered HTML, then drops the SSR bundle.
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const { render } = await import(`${root}dist-ssr/server.js`)
for (const [page, file] of [['landing', 'dist/index.html'], ['download', 'dist/download/index.html']]) {
  const path = root + file
  const html = readFileSync(path, 'utf8')
  if (!html.includes('<div id="root"></div>')) throw new Error(`${file}: no empty #root`)
  writeFileSync(path, html.replace('<div id="root"></div>', `<div id="root">${render(page)}</div>`))
  console.log('prerendered', file)
}
rmSync(root + 'dist-ssr', { recursive: true, force: true })
