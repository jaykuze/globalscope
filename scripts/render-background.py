import numpy as np
from PIL import Image, ImageFilter
from global_land_mask import globe

W, H = 3200, 1800
rng = np.random.default_rng(7)

# ---------- land map (equirectangular), downsampled ----------
mask = (~globe._mask[::3, ::3]).astype(np.float32)   # stored as water, north at row 0        # 2700 x 5400, row 0 = south? check
lat_n, lon_n = mask.shape
# global_land_mask rows go from lat -90 (row 0) to +90
def lat_row(lat): return np.clip(((90 - lat) / 180 * (lat_n - 1)).astype(int), 0, lat_n - 1)
def lon_col(lon): return np.clip((((lon + 180) % 360) / 360 * (lon_n - 1)).astype(int), 0, lon_n - 1)

def noise(h, w, octaves, seed):
    r = np.random.default_rng(seed)
    out = np.zeros((h, w), np.float32); amp = 1.0; tot = 0
    for o in range(octaves):
        gh, gw = 4 * 2 ** o, 8 * 2 ** o
        g = Image.fromarray((r.random((gh, gw)) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)
        out += np.asarray(g, np.float32) / 255 * amp; tot += amp; amp *= 0.55
    return out / tot

# ---------- background: deep space ----------
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
img = np.zeros((H, W, 3), np.float32)
img[:] = [0.012, 0.016, 0.035]
# faint milky band
band = np.exp(-((yy - (H * 0.15 + xx * 0.35)) / 260) ** 2) * noise(H, W, 5, 3)
img += band[..., None] * np.array([0.06, 0.05, 0.09])
# stars
n = 5200
sx, sy = rng.integers(0, W, n), rng.integers(0, H, n)
b = rng.random(n) ** 2.2
tint = rng.choice([[1, 1, 1], [0.8, 0.88, 1], [1, 0.92, 0.8]], n)
for x, y, br, t in zip(sx, sy, b, tint):
    img[y, x] += np.array(t) * (0.55 + br * 2.2)
    if br > 0.35:
        for dx, dy in ((1,0),(-1,0),(0,1),(0,-1)):
            if 0 <= x+dx < W and 0 <= y+dy < H: img[y+dy, x+dx] += np.array(t) * br * 0.9
    if br > 0.8:
        y0, y1, x0, x1 = max(0, y-14), min(H, y+15), max(0, x-14), min(W, x+15)
        gy, gx = np.mgrid[y0:y1, x0:x1]
        dd = np.hypot(gx - x, gy - y)
        spike = (np.exp(-np.abs(gx - x) * 1.4) + np.exp(-np.abs(gy - y) * 1.4)) * np.exp(-dd / 6)
        img[y0:y1, x0:x1] += (np.exp(-dd / 2.2) * 0.9 + spike * 0.5)[..., None] * np.array(t) * br

# ---------- sun, upper left, far behind ----------
sunx, suny = W * 0.13, H * 0.16
d = np.hypot(xx - sunx, yy - suny)
glow = 1.6 * np.exp(-d / 26) + 0.55 * np.exp(-d / 140) + 0.18 * np.exp(-d / 520)
img += glow[..., None] * np.array([1.0, 0.86, 0.62])
core = np.clip(1 - d / 22, 0, 1)
img += core[..., None] * 3
# soft rays
ang = np.arctan2(yy - suny, xx - sunx)
rays = (np.cos(ang * 6) ** 16 + 0.6 * np.cos(ang * 11 + 1) ** 24) * np.exp(-d / 260) * 0.16
img += rays[..., None] * np.array([1, 0.9, 0.7])

# ---------- Earth, bottom right ----------
R = 1013
cx, cy = W * 0.86, H * 1.02
dx, dy = (xx - cx) / R, (yy - cy) / R
r2 = dx * dx + dy * dy
inside = r2 <= 1
dz = np.sqrt(np.clip(1 - r2, 0, 1))
# sphere normal: x right, y up, z toward viewer
nx, ny, nz = dx, -dy, dz
# rotate so the view centres on the Atlantic (lat 28, lon -35)
lat0, lon0 = np.radians(28), np.radians(-35)
# inverse orthographic projection
rho = np.sqrt(nx ** 2 + ny ** 2)
c = np.arcsin(np.clip(rho, 0, 1))
lat = np.arcsin(np.clip(np.cos(c) * np.sin(lat0) + np.where(rho > 0, ny * np.sin(c) * np.cos(lat0) / np.maximum(rho, 1e-9), 0), -1, 1))
lon = lon0 + np.arctan2(nx * np.sin(c), rho * np.cos(c) * np.cos(lat0) - ny * np.sin(c) * np.sin(lat0))
latd, lond = np.degrees(lat), np.degrees(lon)

land = mask[lat_row(latd), lon_col(lond)]
land = np.asarray(Image.fromarray((land * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)), np.float32) / 255

tex = noise(H, W, 7, 11)
fine = noise(H, W, 9, 12)
alat = np.abs(latd)
# land texture sampled on the globe so it sticks to the continents
def geo_noise(h, w, octv, seed):
    n = noise(h, w, octv, seed)
    return n[np.clip(((90 - latd) / 180 * (h - 1)).astype(int), 0, h - 1), np.clip((((lond + 180) % 360) / 360 * (w - 1)).astype(int), 0, w - 1)]
terr = geo_noise(2048, 4096, 9, 41)
terr2 = geo_noise(2048, 4096, 10, 42)
# shallow water near coasts: blur the land mask
coast = np.asarray(Image.fromarray((land * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(10)), np.float32) / 255
deep = np.array([0.01, 0.06, 0.20]); mid = np.array([0.03, 0.17, 0.40]); shallow = np.array([0.10, 0.42, 0.55])
ocean = deep + (mid - deep) * (0.4 + 0.6 * tex[..., None])
ocean = ocean + (shallow - ocean) * (np.clip(coast * 1.6, 0, 1) ** 1.5)[..., None] * 0.8
# land biomes by latitude, broken up by noise
rain = np.array([0.07, 0.24, 0.07]); forest = np.array([0.12, 0.27, 0.10]); grass = np.array([0.33, 0.40, 0.17])
desert = np.array([0.72, 0.58, 0.36]); tundra = np.array([0.40, 0.38, 0.30]); ice = np.array([0.93, 0.95, 0.98])
w_rain = np.clip(1 - alat / 14, 0, 1) * (0.6 + 0.6 * terr)
w_des = np.clip(1 - np.abs(alat - 25) / 11, 0, 1) * np.clip(terr * 1.6 - 0.25, 0, 1)
w_grass = np.clip(1 - np.abs(alat - 38) / 14, 0, 1) * (0.5 + 0.5 * terr2)
w_tun = np.clip((alat - 55) / 10, 0, 1)
w_for = np.full_like(alat, 0.55)
ws = np.stack([w_rain, w_des, w_grass, w_tun, w_for], -1) + 1e-6
ws = ws / ws.sum(-1, keepdims=True)
landc = (ws[..., 0:1] * rain + ws[..., 1:2] * desert + ws[..., 2:3] * grass + ws[..., 3:4] * tundra + ws[..., 4:5] * forest)
# mountains and ridges: bright streaks from fine noise
ridge = np.clip((1 - np.abs(terr2 * 2 - 1)) ** 6 * 1.4, 0, 1)
landc = landc * (0.7 + 0.6 * fine[..., None]) + ridge[..., None] * np.array([0.25, 0.22, 0.18])
polar = np.clip((alat - 64) / 6, 0, 1) + (latd < -62)
landc = landc * (1 - np.clip(polar, 0, 1)[..., None]) + ice * np.clip(polar, 0, 1)[..., None]
surf = ocean * (1 - land[..., None]) + landc * land[..., None]
seaice = np.clip((alat - 74) / 5, 0, 1) * (0.6 + 0.4 * fine)
surf = surf * (1 - seaice[..., None]) + ice * seaice[..., None]

# clouds: large weather systems plus fine wisps, thinner over deserts
cl = geo_noise(1024, 2048, 8, 21)
wisp = geo_noise(2048, 4096, 10, 22)
streak = geo_noise(512, 4096, 9, 23)   # stretched east-west like jet-stream cloud bands
band = 0.04 * np.cos(np.radians(latd) * 4)
# turbulent noise gives sharp swirls and edges like real weather
turb = 1 - np.abs(2 * wisp - 1)
turb2 = 1 - np.abs(2 * streak - 1)
base = cl * 0.45 + turb * 0.3 + turb2 * 0.25 + band
clouds = np.clip((base - 0.68) * 6.0, 0, 1) ** 1.1 * np.clip((82 - alat) / 18, 0, 1)
clouds = np.clip(clouds * (0.55 + 0.6 * turb), 0, 0.95)
clouds *= (1 - 0.6 * w_des / (w_des.max() + 1e-6) * land)
surf = surf * (1 - clouds[..., None]) + np.array([0.97, 0.97, 1.0]) * clouds[..., None]
# cloud shadows soften the ground under them
surf *= (1 - 0.15 * np.clip(clouds * 2, 0, 1))[..., None] * (1 - clouds[..., None]) + clouds[..., None]

# lighting from the sun (upper left, slightly behind)
L = np.array([-0.62, 0.5, 0.6]); L = L / np.linalg.norm(L)
lam = nx * L[0] + ny * L[1] + nz * L[2]
day = np.clip(lam * 1.15 + 0.06, 0, 1) ** 0.85
spec = np.clip((nx * L[0] + ny * L[1] + (nz + 1) * L[2]) / np.sqrt(2 * (1 + L[2])), 0, 1) ** 60 * (1 - land) * (1 - clouds) * 0.9
shaded = surf * day[..., None] + spec[..., None] * np.array([1, 0.95, 0.85])
# city lights on the night side
night = np.clip(-lam * 3, 0, 1)
cities = (noise(H, W, 7, 33) > 0.62) * land * night * (alat < 60)
shaded += cities[..., None] * np.array([0.9, 0.65, 0.3]) * 0.35
# limb darkening + blue atmosphere scattering at the edge
edge = 1 - dz
shaded = shaded * (0.55 + 0.45 * dz[..., None] ** 0.35)
shaded += (edge ** 3)[..., None] * np.array([0.25, 0.5, 1.0]) * np.clip(lam + 0.35, 0, 1)[..., None] * 0.9
import os
if not os.environ.get('NO_EARTH'): img = np.where(inside[..., None], shaded, img)

# atmosphere glow outside the limb
rr = np.sqrt(r2)
halo = np.exp(-np.clip(rr - 1, 0, None) * R / 22) * (rr > 1)
lit = np.clip((nx * L[0] + ny * L[1]) / np.maximum(rr, 1e-6) + 0.45, 0, 1)
if not os.environ.get('NO_EARTH'): img += (halo * lit)[..., None] * np.array([0.3, 0.55, 1.0]) * 0.9

# gentle vignette at top so the header text reads well
img *= (0.8 + 0.2 * np.clip(yy / (H * 0.4), 0, 1))[..., None]

out = (np.clip(img, 0, 1) ** (1 / 1.1) * 255).astype(np.uint8)
Image.fromarray(out).save(os.environ.get('OUT','/home/claude/newsreel/space.jpg'), quality=86, optimize=False, progressive=True)
Image.fromarray(out).resize((1600, 900), Image.LANCZOS).save(os.environ.get('OUT_SMALL','/home/claude/newsreel/space-small.jpg'), quality=84, progressive=True)
print('ok')
