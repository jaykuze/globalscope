# Global Scope's background theme: an upbeat, repeating news beat under a smooth, melancholy solo violin,
# building to a crescendo and settling back so it loops. Real recorded strings and timpani; the news beat
# (kick, snare, hi-hat, the ticking news clock and a pulsing bass) is synthesised.
# Samples: VS Chamber Orchestra Community Edition (VSCO-2-CE, CC0 public domain),
#   https://github.com/sgossner/VSCO-2-CE  - solo violin, violin/viola/cello sections, double bass, timpani.
# Only the steady ticking "news clock" chime is synthesised.
# 120 BPM, D minor, 48 bars = 96 seconds (1:36), loops seamlessly.
# Run: python3 scripts/make-jingle.py /path/to/VSCO-2-CE   -> jingle.wav (then encode to MP3)
import sys, re, glob, os, wave
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

LIB = sys.argv[1] if len(sys.argv) > 1 else 'VSCO-2-CE'
SR = 44100
BPM = 120
BEAT = 60 / BPM
BAR = 4 * BEAT
BARS = 48
LEN = int(round(BARS * BAR * SR))
TAIL = int(6.0 * SR)
N = LEN + TAIL
rng = np.random.default_rng(11)
MIX = np.zeros((2, N))
VIOL = np.zeros((2, N))   # the violins get their own (softened) bus

NOTE = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11}
def midi_of(name, octv): return 12 * (int(octv) + 1) + NOTE[name]
def at(bar, beat=0.0): return int(round((bar * 4 + beat) * BEAT * SR))


def read_wav(path):
    with wave.open(path) as w:
        ch, sw, n = w.getnchannels(), w.getsampwidth(), w.getnframes()
        raw = w.readframes(n)
    if sw == 2:
        x = np.frombuffer(raw, '<i2').astype(np.float32) / 32768
    elif sw == 3:
        b = np.frombuffer(raw, np.uint8).reshape(-1, 3)
        v = (b[:, 0].astype(np.int32) | (b[:, 1].astype(np.int32) << 8) | (b[:, 2].astype(np.int32) << 16))
        v = np.where(v >= 1 << 23, v - (1 << 24), v)
        x = v.astype(np.float32) / (1 << 23)
    else:
        raise ValueError(sw)
    x = x.reshape(-1, ch).T
    if ch == 1: x = np.vstack([x, x])
    env = np.abs(x).max(0)                          # trim the silence before the note starts
    start = int(np.argmax(env > env.max() * 0.02))
    return x[:, max(0, start - 200):]


def load(folder, pick=None):
    """{midi: [samples]} for every file in a folder, optionally filtered by a substring (dynamic layer)."""
    out = {}
    for f in sorted(glob.glob(os.path.join(LIB, folder, '*.wav'))):
        base = os.path.basename(f)
        if pick and pick not in base: continue
        m = re.search(r'_([A-G]#?)(-?\d)_', base)
        if not m: continue
        out.setdefault(midi_of(*m.groups()), []).append(read_wav(f))
    if not out: raise SystemExit(f'no samples in {folder}')
    return out


def note(bank, midi, dur, vel=1.0, attack=0.15, release=0.6):
    """Play a recorded note at a pitch: nearest sample, resampled, with a soft attack and release."""
    keys = np.array(list(bank))
    k = int(keys[np.argmin(np.abs(keys - midi))])
    smp = bank[k][rng.integers(len(bank[k]))]
    ratio = 2 ** ((midi - k) / 12)
    n = int((dur + release) * SR)
    pos = np.arange(n) * ratio
    pos = pos[pos < smp.shape[1] - 1]
    out = np.vstack([np.interp(pos, np.arange(smp.shape[1]), smp[c]) for c in range(2)])
    n = out.shape[1]
    a = int(attack * SR)
    env = np.ones(n)
    if a: env[:min(a, n)] = np.linspace(0, 1, min(a, n)) ** 1.5
    hold = int(dur * SR)
    if hold < n: env[hold:] *= np.linspace(1, 0, n - hold) ** 1.4
    return out * env * vel


def add(sig, pos, gain=1.0, pan=0.0, bus=None):
    if pos >= N: return
    bus = MIX if bus is None else bus
    sig = sig[:, :N - pos] * gain
    l, r = np.cos((pan + 1) * np.pi / 4) * 1.414, np.sin((pan + 1) * np.pi / 4) * 1.414
    bus[0, pos:pos + sig.shape[1]] += sig[0] * l
    bus[1, pos:pos + sig.shape[1]] += sig[1] * r


def lowpass(x, fc): return sosfilt(butter(2, fc / (SR / 2), 'low', output='sos'), x)
def highpass(x, fc): return sosfilt(butter(2, fc / (SR / 2), 'high', output='sos'), x)



print('loading samples...')
SOLO = load('Strings/Solo Violin/Arco Vib', '_p')          # soft, singing solo violin (the gentle layer: no edge)
VLN = load('Strings/Violin Section/susVib', '_v1')         # a few violins together, for the crescendo
VLA = load('Strings/Viola Section/susvib', '_v1')
VC = load('Strings/Cello Section/susvib', '_v1')
CB = load('Strings/Solo Contrabass/SusVib', '_v1')

TIMP = {}
for f in sorted(glob.glob(os.path.join(LIB, 'Percussion/Timpani/Timpani*_Hit_v3_rr1_Sum.wav'))):
    x = read_wav(f)
    seg = x[0, int(0.05 * SR):int(0.8 * SR)]
    spec = np.abs(np.fft.rfft(seg * np.hanning(len(seg))))
    fr = np.fft.rfftfreq(len(seg), 1 / SR)
    band = (fr > 50) & (fr < 220)
    f0 = fr[band][np.argmax(spec[band])]
    TIMP[int(round(69 + 12 * np.log2(f0 / 440)))] = [x]
ROLL = [read_wav(f) for f in sorted(glob.glob(os.path.join(LIB, 'Percussion/Timpani/Rolls/*Roll_v3*.wav')))]

# ---------- harmony (D minor) ----------
D, F, G, A, Bb, C = 50, 53, 55, 57, 58, 48
CHORD = {'Dm': (D, [0, 3, 7]), 'Bb': (Bb - 12, [0, 4, 7]), 'F': (F, [0, 4, 7]), 'C': (C, [0, 4, 7]),
         'Gm': (G - 12, [0, 3, 7]), 'A': (A - 12, [0, 4, 7])}
PROG = ['Dm', 'Bb', 'F', 'C', 'Gm', 'Bb', 'A', 'Dm']
CRESC = ['Gm', 'Gm', 'Bb', 'Bb', 'C', 'C', 'A', 'A']
# 0 intro | 1 beat + theme | 2 beat + theme, higher | 3 crescendo | 4 full (peak) | 5 settles back down (loops to the intro)
def section(bar): return bar // 8
def chord(bar): return CHORD[CRESC[bar % 8]] if section(bar) == 3 else CHORD[PROG[bar % 8]]

# ---------- the news beat: the same quick pattern all the way through ----------
def tone(freq, dur, decay):
    n = int(dur * SR); t = np.arange(n) / SR
    s = np.sin(2 * np.pi * freq * t) * np.minimum(1, t / 0.002) * np.exp(-t * decay)
    return np.vstack([s, s])
def kick():
    n = int(0.32 * SR); t = np.arange(n) / SR
    f = 46 + 90 * np.exp(-t * 28)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 11) * np.minimum(1, t / 0.001)
    return np.vstack([s, s])
def snare():
    n = int(0.18 * SR); t = np.arange(n) / SR
    nz = sosfilt(butter(2, [1200 / (SR / 2), 6000 / (SR / 2)], 'band', output='sos'), rng.standard_normal(n))
    s = nz * np.exp(-t * 26) * 0.8 + np.sin(2 * np.pi * 190 * t) * np.exp(-t * 30) * 0.5
    return np.vstack([s, s])
def hat(open_=False):
    n = int((0.12 if open_ else 0.035) * SR); t = np.arange(n) / SR
    s = highpass(rng.standard_normal(n), 7000) * np.exp(-t * (30 if open_ else 110))
    return np.vstack([s, s])
def pulse(midi, dur=0.11):   # the driving bass pulse: a soft, rounded synth note on every 8th
    n = int(dur * SR); t = np.arange(n) / SR; f = 440 * 2 ** ((midi - 69) / 12)
    saw = 2 * ((f * t) % 1) - 1
    s = lowpass(saw, 700) * np.minimum(1, t / 0.004) * np.exp(-t * 18)
    return np.vstack([s, s])
K, S = kick(), snare()
for bar in range(BARS):
    sec, root = section(bar), chord(bar)[0]
    while root > 45: root -= 12
    last = bar == BARS - 1
    for s16 in range(16):          # the ticking news clock
        on = s16 % 4 == 0
        add(tone(1568.0 if on else 1175.0, 0.05, 42) * (0.7 if s16 == 0 else 0.5 if on else 0.2), at(bar, s16 / 4), gain=0.12, pan=0.25 if s16 % 2 else -0.25)
    for e in range(8):             # the bass pulse
        add(pulse(root + (12 if e % 4 == 3 else 0)), at(bar, e / 2), gain=0.22 if sec else 0.14)
    if sec == 0 and bar < 4: continue          # the drums come in on bar 5
    if last: continue                           # the last bar breathes before the loop starts again
    drums = 0.6 if sec == 0 else 1.0
    for b in (0, 2): add(K, at(bar, b), gain=0.42 * drums)
    add(K, at(bar, 2.5), gain=0.26 * drums)
    if sec > 0:
        for b in (1, 3): add(S, at(bar, b), gain=0.16, pan=0.05)
    for e in range(8): add(hat(e == 7 and bar % 2 == 1), at(bar, e / 2), gain=0.05 if e % 2 else 0.035, pan=0.3)
    if sec == 3 and bar >= 30:                 # snare build into the peak
        for s16 in range(16 if bar == 31 else 8):
            add(S, at(bar, s16 / (4 if bar == 31 else 2)), gain=0.05 + 0.10 * s16 / 16, pan=0.05)

# ---------- soft string bed: long held chords ----------
for bar in range(BARS):
    root, iv = chord(bar)
    sec = section(bar)
    soft = {0: 0.5, 1: 0.75, 2: 0.8, 3: 0.75 + 0.3 * (bar % 8) / 7, 4: 1.05, 5: 0.75 - 0.25 * (bar % 8) / 7}[sec]
    hold = BAR + 0.15
    add(note(VC, root, hold, 0.9, attack=0.4, release=1.2), at(bar), gain=0.45 * soft, pan=-0.35)
    add(note(VLA, root + 12 + iv[1], hold, 0.8, attack=0.5, release=1.2), at(bar), gain=0.32 * soft, pan=0.25)
    add(note(VLA, root + 12 + iv[2], hold, 0.8, attack=0.5, release=1.2), at(bar), gain=0.27 * soft, pan=0.1)
    if sec >= 1: add(note(CB, root - 12, hold, 0.9, attack=0.3, release=1.0), at(bar), gain=0.30 * soft)

# ---------- timpani: the crescendo roll and the hits at the peak ----------
def timp(midi, vel=1.0):
    keys = np.array(list(TIMP)); k = int(keys[np.argmin(np.abs(keys - midi))])
    return note(TIMP, midi if abs(midi - k) <= 5 else k, 2.5, vel, attack=0.0, release=1.5)
if ROLL:
    r = ROLL[0]; n = min(r.shape[1], int(4 * BAR * SR))
    roll = r[:, :n] * np.linspace(0.05, 1.0, n) ** 2       # swells over the last 4 bars of the build
    add(roll, at(28), gain=0.55)
for bar in range(32, 40):
    root = chord(bar)[0] - 12
    while root > 50: root -= 12
    while root < 38: root += 12
    add(timp(root, 1.0), at(bar), gain=0.5 if bar > 32 else 0.75)
# a soft cymbal-like swell into the peak (filtered noise, rising)
n = int(2 * BAR * SR); t = np.linspace(0, 1, n)
sw = highpass(rng.standard_normal(n), 4000) * t ** 3 * 0.25
add(np.vstack([sw, sw]), at(30), gain=0.35)

# ---------- the violin: long, smooth, melancholy lines (original tune) ----------
THEME_A = [(0, 69, 2), (2, 74, 2), (4, 77, 4), (8, 76, 3), (11, 74, 1), (12, 76, 4),
           (16, 74, 2), (18, 70, 2), (20, 74, 2), (22, 77, 2), (24, 76, 3), (27, 73, 1), (28, 74, 4)]
THEME_B = [(0, 81, 4), (4, 79, 2), (6, 77, 2), (8, 77, 2), (10, 76, 2), (12, 79, 4),
           (16, 79, 2), (18, 77, 2), (20, 74, 4), (24, 76, 2), (26, 73, 2), (28, 74, 4)]
def play(theme, start_bar, gain, inst=None, up=0, pan=0.05):
    for off, m, ln in theme:
        dur = ln * BEAT + 0.18                        # each note flows into the next (legato)
        add(note(inst or SOLO, m + up, dur, 1.0, attack=0.35, release=1.2), at(start_bar, off), gain=gain, pan=pan, bus=VIOL)
for off, m, ln in [(0, 69, 8), (8, 74, 8), (16, 72, 8), (24, 73, 8)]:   # intro: a few long, quiet notes
    if off >= 8: add(note(SOLO, m, ln * BEAT + 0.2, 0.8, attack=0.8, release=1.5), at(0, off), gain=0.16, pan=0.05, bus=VIOL)
play(THEME_A, 8, 0.30)
play(THEME_B, 16, 0.30)
# the crescendo: the solo violin climbs in long notes while a few more violins join, growing louder bar by bar
for i, (m, sec_m) in enumerate(zip([74, 74, 77, 77, 79, 79, 81, 81], [67, 69, 70, 72, 72, 76, 76, 73])):
    g = 0.22 + 0.16 * i / 7
    if i % 2 == 0: add(note(SOLO, m, 2 * BAR + 0.2, 1.0, attack=0.6, release=1.2), at(24 + i), gain=g, pan=0.05, bus=VIOL)
    add(note(VLN, sec_m, BAR + 0.2, 0.9, attack=0.5, release=1.0), at(24 + i), gain=0.06 + 0.16 * i / 7, pan=-0.15, bus=VIOL)
play(THEME_B, 32, 0.34)                          # the peak: the high theme, with the violins underneath
play(THEME_B, 32, 0.13, inst=VLN, up=-12, pan=-0.2)
play(THEME_A, 40, 0.24)                          # settling back down
# ---------- loop seam, room, level ----------
# the violins: a gentle top-end roll-off so they're smooth, never edgy
VIOL = np.vstack([lowpass(VIOL[0], 6000), lowpass(VIOL[1], 6000)])
MIX += VIOL
# the overall rise and fall: quiet intro, building, the peak, and back down to where the loop starts
bars = np.arange(N) / SR / BAR
curve = np.interp(bars, [0, 8, 16, 24, 31.5, 32, 40, 47, 48, 60], [0.58, 0.62, 0.64, 0.64, 1.0, 1.0, 0.92, 0.56, 0.58, 0.58])
MIX *= curve
mix = MIX[:, :LEN].copy()
mix[:, :TAIL] += MIX[:, LEN:LEN + TAIL]          # the end's ring-out flows into the start
ir_n = int(1.8 * SR)
ir = rng.standard_normal((2, ir_n)) * np.exp(-np.arange(ir_n) / SR * 3.2)
ir = np.vstack([lowpass(ir[0], 5000), lowpass(ir[1], 5000)]) * 0.012
wet = np.vstack([fftconvolve(np.concatenate([mix[c, -ir_n:], mix[c]]), ir[c])[ir_n:ir_n + LEN] for c in range(2)])
mix = highpass(mix + wet * 0.5, 35)
peak = np.max(np.abs(mix))
mix = np.tanh(mix / peak * 1.1) / np.tanh(1.1) * 0.93
f = int(0.008 * SR); ramp = np.linspace(0, 1, f)
mix[:, :f] *= ramp; mix[:, -f:] *= ramp[::-1]
with wave.open('jingle.wav', 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((mix.T * 32767).astype('<i2').tobytes())
print('jingle.wav', LEN / SR, 'seconds')
