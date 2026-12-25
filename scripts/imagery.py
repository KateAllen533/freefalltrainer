"""Downloads the ground imagery and finds the trees in it. Run by hand; the results are committed.

Imagery: USGS NAIP Plus, The National Map (USGS, USDA). Public domain.
Needs Pillow and numpy.
"""
import io
import json
import math
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / 'src/public/ground'
SERVICE = 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer/exportImage'
RADIUS = 6378137
# Landing target: the mown grass south-east of the hangars at Skydive Spaceland Houston (TE88), Rosharon, TX.
LAT, LON = 29.3514, -95.4517
EAST, NORTH = -2378, 2646  # feet from that point to the target

STRETCH = 1 / math.cos(math.radians(LAT))
X = math.radians(LON) * RADIUS + EAST * 0.3048 * STRETCH
Y = math.log(math.tan(math.pi / 4 + math.radians(LAT) / 2)) * RADIUS + NORTH * 0.3048 * STRETCH


def tile(x0, y0, x1, y1, px):
    url = (f'{SERVICE}?bbox={x0},{y0},{x1},{y1}&bboxSR=3857&imageSR=3857&size={px},{px}&format=jpg'
           f'&compressionQuality=95&bandIds=0,1,2&interpolation=RSP_BilinearInterpolation&f=image')
    for attempt in range(6):
        try:
            with urllib.request.urlopen(url, timeout=90) as r:
                return Image.open(io.BytesIO(r.read())).convert('RGB')
        except Exception as error:
            if attempt == 5:
                raise
            print('retrying:', error, flush=True)
            time.sleep(3 * (attempt + 1))


def fetch(width_ft, px, size=512):
    """A square picture centred on the target, joined from small tiles because the server times out on big ones."""
    half = width_ft * 0.3048 * STRETCH / 2
    count = max(1, px // size)
    step = 2 * half / count
    side = px // count
    out = Image.new('RGB', (side * count, side * count))

    def one(ij):
        i, j = ij
        return ij, tile(X - half + i * step, Y + half - (j + 1) * step, X - half + (i + 1) * step, Y + half - j * step, side)

    with ThreadPoolExecutor(6) as pool:
        for (i, j), picture in pool.map(one, [(i, j) for i in range(count) for j in range(count)]):
            out.paste(picture, (i * side, j * side))
    return out


def sea(image):
    """The photos stop a few miles off the coast. Paint the black gap as open water."""
    a = np.asarray(image).copy()
    a[a.sum(2) < 14] = (38, 66, 92)
    return Image.fromarray(a)


def trees(width_ft=9600, px=3072, spacing=30, limit=9000):
    """Dark, green, rough-textured spots are trees. Returns [east, north, radius] in feet plus a colour."""
    image = fetch(width_ft, px)
    a = np.asarray(image, float)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    light = a.mean(2)
    scale = width_ft / px
    k = 5
    pad = np.pad(light, k, mode='edge')
    c = np.cumsum(np.cumsum(pad, 0), 1)
    c2 = np.cumsum(np.cumsum(pad ** 2, 0), 1)
    n = 2 * k
    box = lambda s: (s[n:, n:] - s[:-n, n:] - s[n:, :-n] + s[:-n, :-n]) / n ** 2
    mean = box(c)[:px, :px]
    rough = np.sqrt(np.maximum(0, box(c2)[:px, :px] - mean ** 2))
    mask = (g > r * 1.06) & (g > b * 1.12) & (mean < 92) & (rough > 9)
    rng = np.random.default_rng(7)
    found = []
    cells = int(width_ft / spacing)
    for i in range(cells):
        for j in range(cells):
            x = int((i + rng.random()) * spacing / scale)
            y = int((j + rng.random()) * spacing / scale)
            if x >= px or y >= px or not mask[y, x]:
                continue
            e, nn = (x - px / 2) * scale, (px / 2 - y) * scale
            shade = a[max(0, y - 3):y + 4, max(0, x - 3):x + 4].reshape(-1, 3).mean(0)
            found.append((math.hypot(e, nn), e, nn, 11 + rng.random() * 11, shade))
    found.sort(key=lambda t: t[0])
    keep = found[:limit]
    print(len(found), 'trees found, keeping', len(keep), 'out to', round(keep[-1][0]), 'ft')
    return [[round(e), round(n_), round(rad), *(int(v) for v in s)] for _, e, n_, rad, s in keep]


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for name, width, px, quality in [('g0', 360000, 2048, 72), ('g1', 120000, 2048, 76), ('g2', 44000, 4096, 74),
                                     ('g3', 13500, 2048, 80), ('g4', 4500, 2048, 82), ('g5', 1500, 2048, 84)]:
        if (OUT / f'{name}.webp').exists():
            continue
        image = sea(fetch(width, px))
        image.save(OUT / f'{name}.webp', quality=quality, method=6)
        print(name, width, (OUT / f'{name}.webp').stat().st_size // 1024, 'KB')
    (OUT / 'trees.json').write_text(json.dumps(trees(), separators=(',', ':')))
