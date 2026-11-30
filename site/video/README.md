# Demo videos

A dev-only page (not part of the site build) that plays the demo videos: `npm run dev`, then
`http://localhost:5190/video/?v=intro` (or `share`, `boards`, `shared`, `activity`, `macapp`). The page is
960 × 540 and is filmed at 2x into 1920 × 1080 frames. `?rec` puts it on the stage kit's virtual clock so a
recorder can step it one 1/30 s frame at a time; `?nocap` hides the captions (the site's intro poster).

- `intro.tsx`: the intro, built from the site's own demos and cards.
- `receipt.tsx`: the phone's quick-save sheet as the app draws it today (`app/src/ShareSheet.tsx`).
- `features.tsx`: the feature videos. Each shows a take of the real web app from `cap/<name>/` (JPEG frames,
  not committed) under captions.

The finished videos and posters are in `site/public/films/`, and the README's posters in `docs/films/`.
