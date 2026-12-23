"""Готовит фото для сайта: photos/01.jpg … 40.jpg -> img/01-480.webp, -1200.

Запуск из папки сайта:  python3 tools/build_images.py   (нужен Pillow: pip install pillow)
Кадр не обрезается: неквадратное фото дополняется до квадрата цветом его края.
"""
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
WIDTHS = (480, 1200)


def square(im):
    w, h = im.size
    if w == h:
        return im
    edge = im.crop((0, 0, 1, h) if w < h else (0, 0, w, 1)).resize((1, 1), Image.Resampling.BOX)
    side = max(w, h)
    out = Image.new("RGB", (side, side), edge.getpixel((0, 0)))
    out.paste(im, ((side - w) // 2, (side - h) // 2))
    return out


(ROOT / "img").mkdir(exist_ok=True)
found = {p.stem.zfill(2): p for p in (ROOT / "photos").iterdir() if p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}}
for stem, path in sorted(found.items()):
    im = square(ImageOps.exif_transpose(Image.open(path)).convert("RGB"))
    for w in WIDTHS:
        size = min(w, im.width)
        im.resize((size, size), Image.Resampling.LANCZOS).save(ROOT / "img" / f"{stem}-{w}.webp", quality=82, method=6)
    print(path.name, "готово")
missing = [f"{i:02d}" for i in range(1, 41) if f"{i:02d}" not in found]
if missing:
    print("Нет фото:", ", ".join(missing))
