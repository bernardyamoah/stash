#!/bin/sh
# One-off: Schibsted Grotesk 400/450/550/600 and JetBrains Mono 400 (pairing boxes only), from the
# phone app's static TTFs to Latin-subset woff2 in fonts/. Needs fonttools and brotli:
#   python3 -m venv /tmp/fontenv && /tmp/fontenv/bin/pip install fonttools brotli
#   PYFTSUBSET=/tmp/fontenv/bin/pyftsubset sh scripts/fonts.sh
set -e
cd "$(dirname "$0")/.."
SRC=../app/assets/fonts
SUBSET=${PYFTSUBSET:-pyftsubset}
U="U+0020-007E,U+00A0-00FF,U+0131,U+0152-0153,U+2010-2027,U+2030-203A,U+20AC,U+2190-2193,U+2212,U+2318,U+2325,U+21E7"
for w in 400 450 550 600; do
  "$SUBSET" "$SRC/SchibstedGrotesk-$w.ttf" --unicodes="$U" --layout-features='kern,liga,tnum,case' --flavor=woff2 --output-file="fonts/SchibstedGrotesk-$w.woff2"
done
"$SUBSET" "$SRC/JetBrainsMono-400.ttf" --unicodes="U+0020-007E" --layout-features='kern' --flavor=woff2 --output-file="fonts/JetBrainsMono-400.woff2"
cp "$SRC/OFL-SchibstedGrotesk.txt" "$SRC/OFL-JetBrainsMono.txt" fonts/
