import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Two static pages (/ and /download), prerendered by scripts/prerender.mjs. The web app is a separate
// Expo export copied into dist/app by scripts/build-app.mjs.
export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    rollupOptions: {
      input: {
        landing: fileURLToPath(new URL('./index.html', import.meta.url)),
        download: fileURLToPath(new URL('./download/index.html', import.meta.url)),
      },
    },
  },
  ssr: { noExternal: true },
  server: { port: 5190, strictPort: true },
})