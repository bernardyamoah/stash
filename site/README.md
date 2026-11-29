# stash.bernardyamoah.com

The Stash website and the web app, served as one Cloudflare Workers static-assets project (`stash-site`, configured in `wrangler.jsonc`). New Pages projects now deploy this way: `wrangler pages project create` delegates to it.

- `/` the landing page and `/download`: Vite, React and TypeScript, prerendered to static HTML at build time.
- `/app/` the web app: the Expo web export of `../app`, built with its base at `/app`.
- `/api/*` belongs to the sync Worker (`../worker`), whose route on the same hostname runs in front of this one.

Go-live: uncomment the `routes` line in `wrangler.jsonc` and run `npm run deploy`; deploy creates the DNS record for stash.bernardyamoah.com.

Design: `copy/design/stash.pen`, frame "Website · stash.bernardyamoah.com". Copy: `design-pass/website/COPY.md`.

## Commands

```sh
npm install
npm run dev        # the two pages at http://localhost:5190 (the web app is not part of dev)
npm run build      # typecheck, build, prerender into dist/
npm run build:app  # export ../app into dist/app (run after build: build empties dist/)
npm run preview    # serve dist/ with Cloudflare's own server, so _headers apply, at http://localhost:8788
npm run deploy     # build, build:app, then wrangler deploy (stash-site.<subdomain>.workers.dev until the domain is on)
```

## How it fits together

- One stylesheet, `src/index.css`: the tokens from `copy/DESIGN.md` as CSS variables, with the dark theme under `prefers-color-scheme`.
- The animated panels are built with the stageshow kit (`src/kit`, vendored) in `src/demos`. Each slot reserves its box in CSS, so nothing shifts when a demo mounts. They loop while on screen, pause off screen and in a hidden tab, and show their poster frame under reduced motion.
- Downloads link to `https://github.com/bernardyamoah/stash/releases/latest/download/<asset>`, the fixed names from `.github/workflows/release.yml`. Version and size come from the GitHub Releases API in the browser and stay hidden until a release exists.
- `public/_headers` sets `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` on `/app` only. The web app's SQLite needs them; the landing pages don't get them.
- Fonts are Schibsted Grotesk and JetBrains Mono, self-hosted from `public/fonts` (OFL licences beside them).
