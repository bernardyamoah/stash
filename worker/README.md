# Stash sync Worker

The one personal backend behind Stash: devices, pairing codes, items and boards in D1, media in R2, and server-side saving for the extension and desktop. The contract is [API.md](API.md).

## Run it locally

```bash
npm install
npm run dev     # applies migrations to the local D1, then serves http://localhost:8787
npm test        # runs the suite inside workerd with its own local D1 and R2
```

Everything stays on this Mac: `wrangler dev --local` keeps D1 and R2 under `.wrangler/state`. Delete that folder to start from an empty library.

Make the first device:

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

## Deploying later

1. Sign in: `npx wrangler login`
2. Create the database: `npx wrangler d1 create stash`, then paste the printed `database_id` into `wrangler.toml`.
3. Create the bucket: `npx wrangler r2 bucket create stash-media`
4. Apply migrations: `npx wrangler d1 migrations apply DB --remote`
5. Deploy: `npx wrangler deploy`
6. Add Jev: `npx wrangler secret put TYPESAFE_API_KEY`
7. Call `POST /v1/library` straight away from the phone. Whoever calls it first owns the library.

If every device is ever lost, reopen the library with `npx wrangler d1 execute stash --remote --command "DELETE FROM library"` and call `POST /v1/library` again. Items and boards stay.

## Notes

- `src/classify.ts` and `src/unfurl.ts` are copies of `app/src/classify.ts` and `app/src/unfurl.ts`. Change the phone's first, then copy the change here, so the phone on its own and the Worker give the same answers.
- `.npmrc` sets `legacy-peer-deps`, because npm 10 crashes resolving vitest's optional peers.
- Saves from the extension keep remote image URLs; they aren't copied into R2.
