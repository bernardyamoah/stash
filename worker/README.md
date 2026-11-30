# Stash sync Worker

The backend behind Stash, one library per person with no accounts: devices, pairing codes, items and boards in D1, media in R2, and server-side saving for the extension and desktop. A device key resolves to its library; every query is scoped to it. The contract is [API.md](API.md).

## Run it locally

```bash
npm install
npm run dev     # applies migrations to the local D1, then serves http://localhost:8787
npm test        # runs the suite inside workerd with its own local D1 and R2
```

Everything stays on this Mac: `wrangler dev --local` keeps D1 and R2 under `.wrangler/state`. Delete that folder to start from an empty library.

Make a library and its first device (each call makes a new one):

```bash
curl -X POST http://localhost:8787/v1/library \
  -H 'content-type: application/json' -d '{"deviceName":"Pixel","kind":"phone"}'
```

Keep the `deviceKey` it returns. It's shown once, and every other call needs it as `Authorization: Bearer <deviceKey>`.

## Settings

| Name | Where | What it does |
| --- | --- | --- |
| `TYPESAFE_API_KEY` | secret | Turns on Jev classification. Without it the Worker uses the phone's rules. |
| `ALLOWED_ORIGINS` | `[vars]` in `wrangler.toml` | Extra CORS origins, comma-separated. `chrome-extension://…`, `tauri://localhost`, `http(s)://tauri.localhost` and `http://localhost:*` are always allowed. |
| `ALLOW_PRIVATE_FETCH` | `.dev.vars`, local only | Set to `1` to let unfurl fetch localhost and private IPs, for testing against a local page. Never set it on the deployed Worker. |

For local secrets, put lines like `TYPESAFE_API_KEY=...` in a `.dev.vars` file next to `wrangler.toml`. It's git-ignored.

## Deployed

The Worker is deployed to Cloudflare as `stash`. Its library address is `https://stash.bernardyamoah.com/api`, so routes live at `https://stash.bernardyamoah.com/api/v1/...`.

- `wrangler.toml` routes only `stash.bernardyamoah.com/api/*` to the Worker; the rest of the hostname is the Pages site. The Worker strips the `/api` prefix, so local dev still serves `/v1` at the root.
- `workers.dev` and preview URLs are off. The route only answers once `stash.bernardyamoah.com` has a proxied DNS record, which adding the Pages custom domain creates.
- D1 database `stash` and R2 bucket `stash-media` already exist, and migrations are applied.
- `ALLOWED_ORIGINS` adds `https://stash.bernardyamoah.com` to the built-in origins.
- `ALLOW_PRIVATE_FETCH` is never set here. `TYPESAFE_API_KEY` isn't set yet.

To ship a change:

```bash
npx wrangler d1 migrations apply DB --remote   # only when migrations/ changed
npx wrangler deploy
```

Add Jev later with `npx wrangler secret put TYPESAFE_API_KEY`.

The first `POST /api/v1/library` claims the library. Call it from the phone as soon as the hostname resolves: until a device claims it, anyone who finds the address can.

If every device has lost its key (app data cleared, a reinstall), run `npm run pair-code` here. It prints a 10-minute code; type it on any device under "Yes, connect it". The library and its devices stay as they are. Add `-- --local` to use it with `npm run dev`.

To throw the devices away and start the library again instead, reopen it with `npx wrangler d1 execute stash --remote --command "DELETE FROM library"` and call `POST /api/v1/library` again. Items and boards stay.

### Starting over on another account

1. `npx wrangler login`
2. `npx wrangler d1 create stash`, then paste the printed `database_id` into `wrangler.toml`.
3. `npx wrangler r2 bucket create stash-media`
4. Change the route in `wrangler.toml` to your own zone.
5. `npx wrangler d1 migrations apply DB --remote`, then `npx wrangler deploy`.

## Notes

- `src/classify.ts` and `src/unfurl.ts` are copies of `app/src/classify.ts` and `app/src/unfurl.ts`. Change the phone's first, then copy the change here, so the phone on its own and the Worker give the same answers.
- `.npmrc` sets `legacy-peer-deps`, because npm 10 crashes resolving vitest's optional peers.
- Saves from the extension keep remote image URLs; they aren't copied into R2.
