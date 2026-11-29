# Draws the Stagger mark (copy/DESIGN.md, Logo): two 4x7 white cards at (3,3) and (9,6) on a
# 16-unit cobalt grid. Writes the macOS squircle source for `npx tauri icon` and the menu-bar
# template (the two cards alone, in black; macOS tints a template image to fit the bar).
# Run: python3 scripts/make-icons.py && npx tauri icon src-tauri/icons/source.png
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / 'src-tauri' / 'icons'
SS = 4  # supersampling for smooth edges

def cards(draw, ox, oy, unit, fill):
    for cx, cy in ((3, 3), (9, 6)):
        x, y = ox + cx * unit, oy + cy * unit
        draw.rounded_rectangle((x, y, x + 4 * unit, y + 7 * unit), radius=1.25 * unit, fill=fill)

# macOS: the squircle sits on Apple's 1024 grid (824 tile, 100 inset); the corner approximates the continuous curve.
img = Image.new('RGBA', (1024 * SS, 1024 * SS), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
tile, inset = 824 * SS, 100 * SS
d.rounded_rectangle((inset, inset, inset + tile, inset + tile), radius=0.2237 * tile, fill='#2B3FFF')
cards(d, inset, inset, tile / 16, 'white')
img.resize((1024, 1024), Image.LANCZOS).save(OUT / 'source.png')

# Menu bar: the cards span units 3..13 both ways, so crop the grid to that 10-unit square.
size = 44  # 22pt at 2x
pad = 4
unit = (size - 2 * pad) * SS / 10
img = Image.new('RGBA', (size * SS, size * SS), (0, 0, 0, 0))
cards(ImageDraw.Draw(img), pad * SS - 3 * unit, pad * SS - 3 * unit, unit, 'black')
img.resize((size, size), Image.LANCZOS).save(OUT / 'tray.png')
