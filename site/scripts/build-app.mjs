// Exports the Expo web app (stash/app) with its base at /app and puts it in dist/app. The COOP/COEP
// headers it needs come from public/_headers, scoped to /app.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const app = fileURLToPath(new URL('../../app', import.meta.url))
const out = fileURLToPath(new URL('../dist/app', import.meta.url))
if (!existsSync(fileURLToPath(new URL('../dist/index.html', import.meta.url)))) throw new Error('Run npm run build first: dist/ has no site yet')
execFileSync('npx', ['expo', 'export', '-p', 'web', '--output-dir', out, '--clear'], {
  cwd: app, stdio: 'inherit', env: { ...process.env, STASH_WEB_BASE: '/app', CI: '1' },
})
console.log('web app exported to dist/app')
