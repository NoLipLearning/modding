"""Tiles the pictures of tools/motion/sheets.mjs into labelled sheets: python3 tools/motion/tile.py DIR OUTDIR [rows]

One row a call and time of day: the opening from the player's eye, from the side, and the middle of it.
"""
import glob
import os
import sys

from PIL import Image, ImageDraw

src, out = sys.argv[1], sys.argv[2]
rows = int(sys.argv[3]) if len(sys.argv) > 3 else 4
os.makedirs(out, exist_ok=True)
W, H = 640, 360
names = sorted({os.path.basename(p).rsplit('.', 2)[0] for p in glob.glob(f'{src}/*.1-open-eye.jpg')})
for n in range(0, len(names), rows):
    part = names[n : n + rows]
    sheet = Image.new('RGB', (W * 3, (H + 22) * len(part)), 'white')
    draw = ImageDraw.Draw(sheet)
    for r, name in enumerate(part):
        for c, tag in enumerate(['1-open-eye', '2-open-side', '3-mid-eye']):
            path = f'{src}/{name}.{tag}.jpg'
            draw.text((c * W + 6, r * (H + 22) + 5), f'{name}  {tag}', fill='black')
            if os.path.exists(path):
                sheet.paste(Image.open(path).resize((W, H)), (c * W, r * (H + 22) + 22))
    sheet.save(f'{out}/sheet-{n // rows + 1:02d}.jpg', quality=82)
    print(f'{out}/sheet-{n // rows + 1:02d}.jpg', *part)
