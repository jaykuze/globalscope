# Composes and renders Global Scope's original background jingle.
# 124 BPM, D minor, 48 bars (about 1 min 33 s), built to loop seamlessly.
# Run: python3 scripts/make-jingle.py   -> jingle.wav (then encode to MP3)
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

SR = 44100
BPM = 124
BEAT = 60 / BPM
BAR = 4 * BEAT
BARS = 48
LEN = int(round(BARS * BAR * SR))
TAIL = int(2.5 * SR)
N = LEN + TAIL
rng = np.random.default_rng(42)


def mtof(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def t_of(bar, beat):
    return int(round((bar * 4 + beat) * BEAT * SR))


def env(n, a=0.005, d=0.1, s=0.6, r=0.08, hold=None):
    """ADSR envelope of n samples (times in seconds)."""
    a_n, d_n, r_n = int(a * SR), int(d * SR), int(r * SR)
    hold_n = max(n - a_n - d_n - r_n, 0) if hold is None else int(hold * SR)
    e = np.concatenate([
        np.linspace(0, 1, max(a_n, 1), endpoint=False),
        np.linspace(1, s, max(d_n, 1), endpoint=False),
        np.full(hold_n, s),
        np.linspace(s, 0, max(r_n, 1)),
    ])
    return e[:n] if len(e) >= n else np.pad(e, (0, n - len(e)))


def saw(f, n, phase=0.0):
    t = np.arange(n) / SR
    return 2 * ((f * t + phase) % 1.0) - 1


def square(f, n, duty=0.5):
    t = np.arange(n) / SR
    return np.where((f * t) % 1.0 < duty, 1.0, -1.0)


def lp(x, cutoff, order=2):
    return sosfilt(butter(order, cutoff, 'low', fs=SR, output='sos'), x)


def hp(x, cutoff, order=2):
    return sosfilt(butter(order, cutoff, 'high', fs=SR, output='sos'), x)


def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], 'band', fs=SR, output='sos'), x)


def add(buf, start, sig, gain=1.0):
    if start >= len(buf):
        return
    end = min(len(buf), start + len(sig))
    buf[start:end] += sig[: end - start] * gain


# One buffer per instrument (mono), mixed and panned at the end
tracks = {k: np.zeros(N) for k in
          ['kick', 'snare', 'hat', 'tick', 'timp', 'bass', 'brass', 'lead', 'bell', 'pad', 'riser', 'counter']}

# ---------------------------------------------------------------- sounds
def kick():
    n = int(0.45 * SR)
    t = np.arange(n) / SR
    f = 45 + 95 * np.exp(-t * 28)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t * 7) + 0.15 * np.sin(ph * 2) * np.exp(-t * 30)


def snare():
    n = int(0.25 * SR)
    t = np.arange(n) / SR
    noise = bp(rng.standard_normal(n), 900, 7000) * np.exp(-t * 18)
    body = np.sin(2 * np.pi * 190 * t) * np.exp(-t * 25)
    return noise * 0.8 + body * 0.5


def hat(open_=False):
    n = int((0.22 if open_ else 0.05) * SR)
    t = np.arange(n) / SR
    return hp(rng.standard_normal(n), 7000) * np.exp(-t * (14 if open_ else 70))


def tick():
    n = int(0.03 * SR)
    t = np.arange(n) / SR
    return np.sin(2 * np.pi * 3200 * t) * np.exp(-t * 180)


def timpani(m=38):
    n = int(1.8 * SR)
    t = np.arange(n) / SR
    f = mtof(m) * (1 + 0.06 * np.exp(-t * 12))
    ph = 2 * np.pi * np.cumsum(f) / SR
    tone = np.sin(ph) + 0.4 * np.sin(ph * 1.5) * np.exp(-t * 3)
    thump = lp(rng.standard_normal(n), 400) * np.exp(-t * 30)
    return (tone * np.exp(-t * 2.2) + thump * 0.6)


def bass_note(m, dur):
    n = int(dur * SR)
    s = saw(mtof(m), n) * 0.6 + square(mtof(m) / 2, n) * 0.4
    return lp(s, 900) * env(n, 0.004, 0.08, 0.7, 0.04)


def brass_chord(ms, dur):
    n = int(dur * SR)
    s = np.zeros(n)
    for m in ms:
        for det in (-0.08, 0.0, 0.09):
            s += saw(mtof(m + det), n, phase=rng.random())
    s /= 3 * len(ms)
    # filter "blat": bright attack that closes down
    bright = lp(s, 4200)
    dark = lp(s, 1200)
    e = env(n, 0.006, 0.12, 0.55, 0.06)
    mixw = np.exp(-np.arange(n) / SR * 14)
    return (bright * mixw + dark * (1 - mixw)) * e


def lead_note(m, dur):
    n = int(dur * SR)
    t = np.arange(n) / SR
    vib = 1 + 0.004 * np.sin(2 * np.pi * 5.5 * t) * np.clip(t * 4, 0, 1)
    f = mtof(m) * vib
    ph = np.cumsum(f) / SR
    s = 0.55 * (2 * (ph % 1.0) - 1) + 0.45 * np.where(ph % 1.0 < 0.3, 1.0, -1.0)
    return lp(s, 5200) * env(n, 0.008, 0.1, 0.7, 0.07)


def bell(m, dur=1.2):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = mtof(m)
    mod = np.sin(2 * np.pi * f * 3.5 * t) * 2.2 * np.exp(-t * 4)
    return np.sin(2 * np.pi * f * t + mod) * np.exp(-t * 3.2)


def pad_chord(ms, dur):
    n = int(dur * SR)
    s = np.zeros(n)
    for m in ms:
        for det in (-0.12, 0.12):
            s += saw(mtof(m + det), n, phase=rng.random())
    return lp(s / (2 * len(ms)), 1800) * env(n, 0.35, 0.3, 0.8, 0.5)


def riser(dur):
    n = int(dur * SR)
    t = np.linspace(0, 1, n)
    noise = rng.standard_normal(n)
    out = np.zeros(n)
    # sweep a band-pass upward in slices
    slices = 24
    for i in range(slices):
        a, b = i * n // slices, (i + 1) * n // slices
        lo = 300 + 6000 * (i / slices) ** 2
        out[a:b] = bp(noise[a:b], lo, min(lo * 2.2, 18000))
    return out * t ** 2


# ---------------------------------------------------------------- harmony
DM, BB, F_, C_, GM, A_ = 'Dm', 'Bb', 'F', 'C', 'Gm', 'A'
ROOT = {DM: 38, BB: 34, F_: 41, C_: 36, GM: 43, A_: 33}           # bass roots (octave 2)
TRIAD = {DM: [62, 65, 69], BB: [62, 65, 70], F_: [60, 65, 69],     # brass voicings
         C_: [60, 64, 67], GM: [62, 67, 70], A_: [61, 64, 69]}
PROG_A = [DM, BB, F_, C_]
PROG_B = [GM, BB, DM, A_]

# The main theme (4 bars): (beat, length in beats, midi note)
THEME_A = [
    [(0, .5, 81), (.5, .5, 81), (1, 1, 86), (2, .5, 84), (2.5, 1.5, 81)],
    [(0, .5, 77), (.5, .5, 79), (1, .5, 81), (1.5, 1.5, 82), (3, .5, 81), (3.5, .5, 79)],
    [(0, .75, 81), (.75, .75, 77), (1.5, 1, 84), (2.5, .5, 81), (3, 1, 79)],
    [(0, .5, 76), (.5, .5, 77), (1, 1.5, 79), (2.5, .5, 76), (3, 1, 72)],
]
THEME_A_END = [(0, .5, 76), (.5, .5, 79), (1, 1, 84), (2, 2, 81)]
THEME_B = [
    [(0, .5, 86), (.5, .5, 82), (1, 1, 79), (2, .5, 82), (2.5, 1.5, 86)],
    [(0, .5, 84), (.5, .5, 86), (1, 1, 89), (2, 1, 86), (3, 1, 84)],
    [(0, 1.5, 81), (1.5, .5, 77), (2, .5, 81), (2.5, 1.5, 86)],
    [(0, 1, 85), (1, 1, 88), (2, 2, 81)],
]
STAB_RHYTHM = [(0, .5), (.75, .25), (1.5, .5), (2.5, .25), (3.5, .5)]
BELL_MOTIF = [86, 81, 86, 89, 88, 84, 81, 84]  # eighth notes over 2 bars... played as quarters


# ---------------------------------------------------------------- arrangement
def section(start, bars, prog, *, drums=True, bass=True, brass=True, theme=None,
            octave=0, pad=False, ticker=False, bells=False, counter=False, light=False):
    for b in range(bars):
        bar = start + b
        ch = prog[b % len(prog)]
        if drums:
            add(tracks['kick'], t_of(bar, 0), kick())
            add(tracks['kick'], t_of(bar, 1.75), kick(), 0.8)
            add(tracks['kick'], t_of(bar, 2), kick())
            if b % 2 == 1:
                add(tracks['kick'], t_of(bar, 3.5), kick(), 0.7)
            for beat in (1, 3):
                add(tracks['snare'], t_of(bar, beat), snare())
            for s16 in range(16):
                acc = 1.0 if s16 % 4 == 2 else 0.45
                add(tracks['hat'], t_of(bar, s16 / 4), hat(), acc)
            add(tracks['hat'], t_of(bar, 3.5), hat(True), 0.6)
        if light:
            add(tracks['kick'], t_of(bar, 0), kick(), 0.8)
            add(tracks['snare'], t_of(bar, 3), snare(), 0.5)
        if ticker:
            for s16 in range(16):
                add(tracks['tick'], t_of(bar, s16 / 4), tick(), 1.0 if s16 % 4 == 0 else 0.5)
        if bass:
            r = ROOT[ch]
            for e8 in range(8):
                m = r + (12 if e8 % 2 == 1 else 0)
                add(tracks['bass'], t_of(bar, e8 / 2), bass_note(m, BEAT * 0.45))
        if brass:
            for beat, ln in STAB_RHYTHM:
                add(tracks['brass'], t_of(bar, beat), brass_chord(TRIAD[ch], ln * BEAT))
        if pad:
            add(tracks['pad'], t_of(bar, 0), pad_chord([n - 12 for n in TRIAD[ch]] + [TRIAD[ch][0]], BAR * 1.02))
        if theme is not None:
            phrase = theme[b % len(theme)]
            for beat, ln, m in phrase:
                add(tracks['lead'], t_of(bar, beat), lead_note(m + octave, ln * BEAT * 0.92))
        if counter:
            # sustained harmony a sixth below the theme's first note each bar
            add(tracks['counter'], t_of(bar, 0), lead_note(TRIAD[ch][1] + 12, BAR * 0.95))
        if bells:
            for q in range(4):
                add(tracks['bell'], t_of(bar, q), bell(BELL_MOTIF[(b * 4 + q) % 8]))


# Intro (bars 0-3): timpani, ticker, bell motif, riser into the theme
for b in range(4):
    add(tracks['timp'], t_of(b, 0), timpani(38 if b % 2 == 0 else 33))
section(0, 4, PROG_A, drums=False, bass=False, brass=False, ticker=True, bells=True)
add(tracks['brass'], t_of(3, 2.5), brass_chord(TRIAD[A_], BEAT * 0.5))
add(tracks['brass'], t_of(3, 3.0), brass_chord(TRIAD[A_], BEAT * 0.5))
add(tracks['brass'], t_of(3, 3.5), brass_chord(TRIAD[A_], BEAT * 0.5))
add(tracks['riser'], t_of(2, 0), riser(2 * BAR))

# A (bars 4-11): main theme twice, second time with the resolving ending
section(4, 8, PROG_A, theme=THEME_A[:3] + [THEME_A[3]] + THEME_A[:3] + [THEME_A_END])
add(tracks['timp'], t_of(4, 0), timpani(38))

# B (bars 12-19): new theme over the darker progression, strings join
section(12, 8, PROG_B, theme=THEME_B, pad=True)
add(tracks['timp'], t_of(12, 0), timpani(43))

# Breakdown (bars 20-27): ticker, bells, pad, soft pulse; builds at the end
section(20, 8, [DM, BB, GM, A_], drums=False, brass=False, ticker=True, bells=True, pad=True, light=True)
add(tracks['riser'], t_of(26, 0), riser(2 * BAR))
for s in range(16):  # snare roll in the last bar
    add(tracks['snare'], t_of(27, s / 4), snare(), 0.25 + 0.6 * s / 16)
add(tracks['timp'], t_of(27, 2), timpani(33))

# A' (bars 28-35): theme an octave up, harmony line, full band
section(28, 8, PROG_A, theme=THEME_A[:3] + [THEME_A[3]] + THEME_A[:3] + [THEME_A_END], octave=12, counter=True, pad=True)
add(tracks['timp'], t_of(28, 0), timpani(38))

# B' (bars 36-43): second theme with the ticker on top
section(36, 8, PROG_B, theme=THEME_B, pad=True, ticker=True)
add(tracks['timp'], t_of(36, 0), timpani(43))

# Turnaround (bars 44-47): big stabs, timpani, ends on A to lead back to the intro's D minor
section(44, 4, [DM, BB, C_, A_], theme=[[(0, 2, 86), (2, 2, 84)], [(0, 2, 82), (2, 2, 81)], [(0, 2, 79), (2, 2, 76)], [(0, 1, 73), (1, 3, 76)]], pad=True)
for b in (44, 46):
    add(tracks['timp'], t_of(b, 0), timpani(38 if b == 44 else 36))
add(tracks['riser'], t_of(46, 0), riser(2 * BAR))
add(tracks['timp'], t_of(47, 3), timpani(33), 0.8)

# ---------------------------------------------------------------- mix
gains = {'kick': 0.95, 'snare': 0.42, 'hat': 0.10, 'tick': 0.10, 'timp': 0.55, 'bass': 0.42,
         'brass': 0.42, 'lead': 0.30, 'bell': 0.16, 'pad': 0.20, 'riser': 0.10, 'counter': 0.12}
pans = {'kick': 0, 'snare': 0, 'hat': 0.35, 'tick': -0.4, 'timp': 0, 'bass': 0,
        'brass': 0.15, 'lead': -0.1, 'bell': 0.45, 'pad': -0.25, 'riser': 0.2, 'counter': 0.3}

L = np.zeros(N)
R = np.zeros(N)
send = np.zeros(N)
for k, x in tracks.items():
    x = x * gains[k]
    p = pans[k]
    L += x * np.sqrt((1 - p) / 2) * 1.414
    R += x * np.sqrt((1 + p) / 2) * 1.414
    if k in ('brass', 'lead', 'bell', 'pad', 'snare', 'counter', 'timp'):
        send += x

# Small hall reverb
ir_n = int(1.6 * SR)
t = np.arange(ir_n) / SR
irL = rng.standard_normal(ir_n) * np.exp(-t * 4.2)
irR = rng.standard_normal(ir_n) * np.exp(-t * 4.2)
irL, irR = lp(irL, 6000), lp(irR, 6000)
wet = 0.045
L += fftconvolve(send, irL)[:N] * wet
R += fftconvolve(send, irR)[:N] * wet

# Seamless loop: fold the tail that rings past the end back onto the start
L[:TAIL] += L[LEN:LEN + TAIL]
R[:TAIL] += R[LEN:LEN + TAIL]
L, R = L[:LEN], R[:LEN]

# Master: gentle low-cut, soft clip, normalize to -1 dBFS
L, R = hp(L, 30), hp(R, 30)
peak = max(np.abs(L).max(), np.abs(R).max())
L, R = L / peak * 1.6, R / peak * 1.6
L, R = np.tanh(L), np.tanh(R)
peak = max(np.abs(L).max(), np.abs(R).max())
L, R = L / peak * 0.89, R / peak * 0.89

from scipy.io import wavfile
wavfile.write('/tmp/jingle.wav', SR, (np.stack([L, R], 1) * 32767).astype(np.int16))
print(f'length {LEN / SR:.2f} s')
