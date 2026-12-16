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
g = earth.convert('L').point(lambda v: 255 if v > 28 else 0)
box = g.getbbox(); cx = (box[0] + box[2]) / 2; cy = (box[1] + box[3]) / 2
r = max(box[2] - box[0], box[3] - box[1]) / 2
disk = earth.crop((round(cx - r), round(cy - r), round(cx + r), round(cy + r))).resize((720, 720), Image.LANCZOS)
S = 720 * 4
m = Image.new('L', (S, S), 0)
from PIL import ImageDraw
ImageDraw.Draw(m).ellipse((6, 6, S - 6, S - 6), fill=255)
m = m.resize((720, 720), Image.LANCZOS)
disk.putalpha(m)
disk.save('earth-globe.png')
print('earth-globe.png saved, disk radius', r)

iss = get(['https://images-assets.nasa.gov/image/iss066e080440/iss066e080440~orig.jpg',
           C + 'View_of_the_ISS_taken_during_Crew-2_flyaround_(ISS066-E-080440).jpg?width=4000'])
if iss.width > 3200:
    iss = iss.resize((3200, round(iss.height * 3200 / iss.width)), Image.LANCZOS)
R, G, B = iss.split()
lum = ImageChops.lighter(ImageChops.lighter(R, G), B)
alpha = lum.point(lambda v: max(0, min(255, (v - 12) * 255 // 34)))
# un-mix the black background so colours stay true where the station is see-through
def unmix(ch): return Image.merge('RGB', (ch,)*3).convert('L')
out = Image.new('RGBA', iss.size)
px, al, src = out.load(), alpha.load(), iss.load()
for y in range(iss.height):
    for x in range(iss.width):
        a = al[x, y]
        if a:
            r_, g_, b_ = src[x, y]; k = 255 / max(a, 1)
            px[x, y] = (min(255, int(r_ * k)), min(255, int(g_ * k)), min(255, int(b_ * k)), a)
bb = alpha.point(lambda v: 255 if v > 40 else 0).filter(ImageFilter.MaxFilter(9)).getbbox()
pad = 30
out = out.crop((max(0, bb[0] - pad), max(0, bb[1] - pad), min(iss.width, bb[2] + pad), min(iss.height, bb[3] + pad)))
edge = sum(1 for v in alpha.crop((0, 0, iss.width, 20)).getdata() if v > 60) / (iss.width * 20)
print('iss cropped to', out.size, 'top-edge bright share', round(edge, 3))
out.save('iss.webp', quality=88, method=6)
sm = out.resize((1100, round(out.height * 1100 / out.width)), Image.LANCZOS); sm.save('iss-small.webp', quality=85, method=6)
print('iss.webp saved')
