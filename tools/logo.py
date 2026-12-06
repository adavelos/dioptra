"""Renders logo.png and frontend/public/icon.png — the sidebar mark from App.vue, at icon size.

Same geometry as the inline SVG (24x24 viewBox), scaled up and set on the
accent colour from styles.css so the app icon and the in-app mark are visibly
the same object.
"""
from pathlib import Path

from PIL import Image, ImageDraw

SIZE = 1024
SS = 4                      # supersample factor; PIL has no antialiased lines
ACCENT = (20, 80, 107)      # --accent #14506B
INK = (255, 255, 255)

W = SIZE * SS
img = Image.new("RGBA", (W, W), (0, 0, 0, 0))
d = ImageDraw.Draw(img)

# Rounded square, full bleed. Radius ~18% reads correctly at both 32px and
# 256px, which is the range Windows actually shows.
d.rounded_rectangle([0, 0, W - 1, W - 1], radius=int(W * 0.18), fill=ACCENT)

BOX = W * 0.66             # glyph occupies 66% of the tile
s = BOX / 24.0
ox = (W - BOX) / 2
# The glyph spans y 4..20 of the viewBox, not 0..24; centre on that instead.
oy = (W - 16 * s) / 2 - 4 * s - W * 0.015

def P(*pts):
    return [(ox + x * s, oy + y * s) for x, y in pts]

stroke = int(1.7 * s)       # 1.6 in the SVG, a hair heavier so it holds at 32px

# M3 20 h18 — ground line
d.line(P((3, 20), (21, 20)), fill=INK, width=stroke, joint="curve")
# M6 20 V9 l6-5 6 5 V20 — walls and roof
d.line(P((6, 20), (6, 9), (12, 4), (18, 9), (18, 20)), fill=INK, width=stroke, joint="curve")
# M9.5 20 v-5 h5 v5 — doorway
d.line(P((9.5, 20), (9.5, 15), (14.5, 15), (14.5, 20)), fill=INK, width=stroke, joint="curve")

# Round off the line ends, which PIL leaves square.
r = stroke / 2
for x, y in [(3, 20), (21, 20), (9.5, 20), (14.5, 20)]:
    cx, cy = P((x, y))[0]
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=INK)

ROOT = Path(__file__).resolve().parent.parent
out = img.resize((SIZE, SIZE), Image.LANCZOS)
out.save(ROOT / "logo.png")
out.resize((512, 512), Image.LANCZOS).save(ROOT / "frontend" / "public" / "icon.png")
print("wrote logo.png and frontend/public/icon.png")
