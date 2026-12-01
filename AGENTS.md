# Working on Stash

Design comes before code: `copy/design/stash.pen` and `copy/DESIGN.md` in the parent folder. No emojis and no explainer text in the UI.

## Every release

Each new version (set with `node scripts/version.mjs <version>`, then tagged as the README says) also gets:

1. **What's new copy.** Write it with the `/copywriting` skill: per change, a 2 to 4 word title and one line, plain words, the benefit first. Add the release at the top of `app/src/whatsnew/notes.ts` (version, date, notes, a Lucide icon each). A release with nothing worth telling gets no entry, so nobody sees What's new for it. The app shows it once after the update: Home card then pages on Android, the rail's gift button then the dialog on Mac, its own page on the web. Use the same copy as the GitHub release's body, above the generated changelog (`gh release edit vX.Y.Z --notes-file`).
2. **Pictures, when a change is visual.** Draw the faux UI in stash.pen beside "What's new variants". Export it at 3x in light and dark into `app/assets/whatsnew/<name>.png` and `<name>-dark.png`, then set the note's `picture`. Notes without a picture show their icon.
3. **A short video for each feature.** Most notes need one: make it with the `/brag` or `/stageshow` skill, encode a muted copy small enough to bundle (`ffmpeg -an -vf scale=960:-2 -crf 30`, a few hundred KB) into `app/assets/whatsnew/<name>.mp4`, and set the note's `video`, which What's new plays on the phone, Mac and web in place of the picture. Attach the full video to the GitHub release too: `gh release upload vX.Y.Z <file>.mp4`. Only fix-only or behind-the-scenes notes go without. Say which you chose and why.

Tags, releases and pushes need Bernard's OK.
