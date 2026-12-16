"""Downloads two public-domain NASA photos and prepares them for the site:
earth-globe.png  - the Apollo 17 'Blue Marble' photo of the whole Earth, cut into a circle (for the logo)
iss.webp         - the International Space Station photographed against black space, with the black made see-through
"""
import io, sys, urllib.request
from PIL import Image, ImageChops, ImageFilter
UA = {'User-Agent': 'GlobalScopeArtBot/1.0 (https://github.com/jaykuze/globalscope)'}

def get(urls):
    for u in urls:
        try:
            req = urllib.request.Request(u, headers=UA)
            data = urllib.request.urlopen(req, timeout=120).read()
            im = Image.open(io.BytesIO(data)); im.load()
            print('got', u, im.size); return im.convert('RGB')
        except Exception as e:
            print('failed', u, e)
    sys.exit('no source worked')

C = 'https://commons.wikimedia.org/wiki/Special:FilePath/'
earth = get([C + 'The_Earth_seen_from_Apollo_17.jpg?width=2000',
             'https://images-assets.nasa.gov/image/as17-148-22727/as17-148-22727~orig.jpg'])
import numpy as np
L = np.asarray(earth.convert('L'), dtype=np.float32)
ys, xs = np.nonzero(L > 60)
cx, cy = xs.mean(), ys.mean(); r = (len(xs) / np.pi) ** .5 * 1.005
disk = earth.crop((round(cx - r), round(cy - r), round(cx + r), round(cy + r))).resize((720, 720), Image.LANCZOS)
S = 720 * 4
m = Image.new('L', (S, S), 0)
from PIL import ImageDraw
ImageDraw.Draw(m).ellipse((6, 6, S - 6, S - 6), fill=255)
m = m.resize((720, 720), Image.LANCZOS)
disk.putalpha(m)
disk.save('earth-globe.png')
print('earth-globe.png saved, disk radius', r)

iss = get([C + 'The_station_pictured_from_the_SpaceX_Crew_Dragon_5.jpg?width=4000',
           'https://images-assets.nasa.gov/image/jsc2021e064211_alt/jsc2021e064211_alt~orig.jpg',
           'https://images-assets.nasa.gov/image/iss066e080440/iss066e080440~orig.jpg'])
if iss.width > 3600:
    iss = iss.resize((3600, round(iss.height * 3600 / iss.width)), Image.LANCZOS)
A = np.asarray(iss, dtype=np.float32)
lum = A.max(axis=2)
al = np.clip((lum - 12) * 255 / 34, 0, 255)
h, w = lum.shape
# fade anything touching the photo's own edges so nothing looks cut off
fy = np.clip(np.minimum(np.arange(h), h - 1 - np.arange(h)) / (h * .06), 0, 1)
fx = np.clip(np.minimum(np.arange(w), w - 1 - np.arange(w)) / (w * .06), 0, 1)
al = al * np.outer(fy, fx)
rgb = np.clip(A * 255 / np.maximum(al, 1)[..., None], 0, 255)
rgb[al < 1] = 0
out = Image.fromarray(np.dstack([rgb, al]).astype(np.uint8), 'RGBA')
alpha = out.split()[3]
bb = alpha.point(lambda v: 255 if v > 40 else 0).filter(ImageFilter.MaxFilter(9)).getbbox()
pad = 30
out = out.crop((max(0, bb[0] - pad), max(0, bb[1] - pad), min(iss.width, bb[2] + pad), min(iss.height, bb[3] + pad)))
print('iss cropped to', out.size)
out.save('iss.webp', quality=88, method=6)
sm = out.resize((1200, round(out.height * 1100 / out.width)), Image.LANCZOS); sm.save('iss-small.webp', quality=85, method=6)
print('iss.webp saved')
