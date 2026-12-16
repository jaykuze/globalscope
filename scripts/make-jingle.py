# Global Scope's background theme, played by real recorded strings.
# Samples: VS Chamber Orchestra Community Edition (VSCO-2-CE, CC0 public domain),
#   https://github.com/sgossner/VSCO-2-CE  - solo violin, violin/viola/cello sections, double bass, timpani.
# Only the steady ticking "news clock" chime is synthesised.
# 120 BPM, D minor, 48 bars = 96 seconds, loops seamlessly.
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


def add(sig, pos, gain=1.0, pan=0.0):
    if pos >= N: return
    sig = sig[:, :N - pos] * gain
    l, r = np.cos((pan + 1) * np.pi / 4) * 1.414, np.sin((pan + 1) * np.pi / 4) * 1.414
    MIX[0, pos:pos + sig.shape[1]] += sig[0] * l
    MIX[1, pos:pos + sig.shape[1]] += sig[1] * r


def lowpass(x, fc): return sosfilt(butter(2, fc / (SR / 2), 'low', output='sos'), x)
def highpass(x, fc): return sosfilt(butter(2, fc / (SR / 2), 'high', output='sos'), x)


print('loading samples...')
SOLO = load('Strings/Solo Violin/Arco Vib', '_p')          # soft, singing solo violin
VLN = load('Strings/Violin Section/susVib', '_v1')
VLA = load('Strings/Viola Section/susvib', '_v1')
VC = load('Strings/Cello Section/susvib', '_v1')
CB = load('Strings/Solo Contrabass/SusVib', '_v1')
SPIC = load('Strings/Violin Section/Spic', '_v1')
VCSPIC = load('Strings/Cello Section/spic', '_v1')

# timpani: find each drum's pitch so hits can be tuned to the chord
TIMP = {}
for f in sorted(glob.glob(os.path.join(LIB, 'Percussion/Timpani/Timpani*_Hit_v3_rr1_Sum.wav'))):
    x = read_wav(f)
    seg = x[0, int(0.05 * SR):int(0.8 * SR)]
    spec = np.abs(np.fft.rfft(seg * np.hanning(len(seg))))
    fr = np.fft.rfftfreq(len(seg), 1 / SR)
    band = (fr > 50) & (fr < 220)
    f0 = fr[band][np.argmax(spec[band])]
    TIMP[int(round(69 + 12 * np.log2(f0 / 440)))] = [x]

# ---------- harmony ----------
D, F, G, A, Bb, C = 50, 53, 55, 57, 58, 48
CHORD = {'Dm': (D, [0, 3, 7]), 'Bb': (Bb - 12, [0, 4, 7]), 'F': (F, [0, 4, 7]), 'C': (C, [0, 4, 7]),
         'Gm': (G - 12, [0, 3, 7]), 'A': (A - 12, [0, 4, 7])}
GROOVE = ['Dm', 'Bb', 'F', 'C']
THEME_PROG = ['Dm', 'Bb', 'F', 'C', 'Gm', 'Bb', 'A', 'Dm']
BREAK = ['Gm', 'Bb', 'Dm', 'A']
def section(bar): return bar // 8          # 0 intro, 1 groove, 2 theme, 3 breakdown, 4 full theme, 5 groove
def chord(bar):
    s = section(bar)
    if s in (2, 4): return CHORD[THEME_PROG[bar % 8]]
    if s == 3: return CHORD[BREAK[bar % 4]]
    return CHORD[GROOVE[bar % 4]]

# ---------- the steady news-clock chime: every 16th, accented on the beat ----------
def pip(freq, dur=0.055):
    n = int(dur * SR); t = np.arange(n) / SR
    s = np.sin(2 * np.pi * freq * t) * np.minimum(1, t / 0.002) * np.exp(-t * 40)
    return np.vstack([s, s])
for bar in range(BARS):
    for s16 in range(16):
        on = s16 % 4 == 0
        if section(bar) == 3 and not on: continue
        vel = 0.75 if s16 == 0 else 0.55 if on else 0.22
        add(pip(1568.0 if on else 1175.0) * vel, at(bar, s16 / 4), gain=0.16, pan=0.25 if s16 % 2 else -0.25)

# ---------- string section bed: long held chords ----------
for bar in range(BARS):
    root, iv = chord(bar)
    s = section(bar)
    soft = 0.55 if s == 0 else 0.8 if s == 3 else 1.0
    hold = BAR + 0.15
    add(note(VC, root, hold, 0.9, attack=0.35, release=1.2), at(bar), gain=0.55 * soft, pan=-0.35)
    add(note(VLA, root + 12 + iv[1], hold, 0.8, attack=0.45, release=1.2), at(bar), gain=0.40 * soft, pan=0.25)
    add(note(VLA, root + 12 + iv[2], hold, 0.8, attack=0.45, release=1.2), at(bar), gain=0.34 * soft, pan=0.1)
    if s >= 1:
        add(note(VLN, root + 24 + iv[1], hold, 0.7, attack=0.6, release=1.4), at(bar), gain=0.30 * soft, pan=-0.15)
        add(note(CB, root - 12, hold, 0.9, attack=0.3, release=1.0), at(bar), gain=0.45)

# ---------- pulse: real violins playing short bouncing notes (8ths), cellos on the beat ----------
PULSE = [0, 2, 1, 2, 0, 2, 1, 2]
for bar in range(BARS):
    s = section(bar)
    if s == 3 or (s == 0 and bar < 4): continue
    root, iv = chord(bar)
    for k, idx in enumerate(PULSE):
        add(note(SPIC, root + 24 + iv[idx], 0.22, 0.9 if k % 2 == 0 else 0.65, attack=0.0, release=0.15), at(bar, k / 2), gain=0.22, pan=0.4)
    for b in (0, 1.5, 2.5):
        add(note(VCSPIC, root, 0.25, 0.9, attack=0.0, release=0.2), at(bar, b), gain=0.32, pan=-0.3)

# ---------- timpani ----------
def timp(midi, vel=1.0):
    keys = np.array(list(TIMP)); k = int(keys[np.argmin(np.abs(keys - midi))])
    return note(TIMP, midi if abs(midi - k) <= 5 else k, 2.5, vel, attack=0.0, release=1.5)
for bar in range(BARS):
    s = section(bar)
    root = chord(bar)[0] - 12
    while root > 50: root -= 12
    while root < 38: root += 12
    if s == 0:
        if bar >= 4 and bar % 2 == 0: add(timp(root, 0.8), at(bar), gain=0.5)
        continue
    if s == 3:
        if bar % 2 == 0: add(timp(root, 0.7), at(bar), gain=0.45)
        continue
    add(timp(root, 1.0), at(bar), gain=0.6)
    if bar % 2 == 1: add(timp(root, 0.7), at(bar, 2.5), gain=0.4)
    if bar % 4 == 3: add(timp(root + 7 if root + 7 <= 52 else root - 5, 0.8), at(bar, 3.5), gain=0.42)

# ---------- the melody: a long, singing solo violin (original tune) ----------
THEME = [   # (beat offset within 8 bars, MIDI note, length in beats)
    (0, 69, 2), (2, 74, 2), (4, 77, 3), (7, 74, 1),
    (8, 72, 2), (10, 69, 1), (11, 72, 1), (12, 76, 4),
    (16, 74, 2), (18, 79, 2), (20, 77, 3), (23, 74, 1),
    (24, 76, 2), (26, 73, 2), (28, 74, 4),
]
def melody(start_bar, up=0, vel=1.0, gain=0.5, section_double=False):
    for off, m, ln in THEME:
        dur = ln * BEAT + 0.12                       # notes overlap slightly: legato
        add(note(SOLO, m + up, dur, vel, attack=0.18, release=0.7), at(start_bar, off), gain=gain, pan=0.05)
        if section_double:
            add(note(VLN, m + up - 12, dur, 0.7, attack=0.25, release=0.9), at(start_bar, off), gain=gain * 0.45, pan=-0.2)
melody(16, 0, 0.9, 0.55)
melody(32, 12, 1.0, 0.50, section_double=True)
for off, m, ln in [(0, 74, 6), (6, 72, 2), (8, 70, 4), (12, 69, 4), (16, 67, 6), (22, 69, 2), (24, 73, 8)]:
    add(note(SOLO, m, ln * BEAT + 0.15, 0.7, attack=0.4, release=1.0), at(24, off), gain=0.42, pan=-0.05)
for start in (8, 40):
    for off, m, ln in [(0, 81, 8), (8, 79, 8), (16, 77, 8), (24, 76, 8)]:
        add(note(VLN, m, ln * BEAT + 0.2, 0.6, attack=0.8, release=1.2), at(start, off), gain=0.16, pan=0.3)

# ---------- loop seam, room, level ----------
mix = MIX[:, :LEN].copy()
mix[:, :TAIL] += MIX[:, LEN:LEN + TAIL]          # the end's ring-out flows into the start
ir_n = int(1.8 * SR)
ir = rng.standard_normal((2, ir_n)) * np.exp(-np.arange(ir_n) / SR * 3.2)
ir = np.vstack([lowpass(ir[0], 5000), lowpass(ir[1], 5000)]) * 0.012
wet = np.vstack([fftconvolve(np.concatenate([mix[c, -ir_n:], mix[c]]), ir[c])[ir_n:ir_n + LEN] for c in range(2)])
mix = highpass(mix + wet * 0.5, 35)
peak = np.max(np.abs(mix))
mix = np.tanh(mix / peak * 1.3) / np.tanh(1.3) * 0.93
f = int(0.008 * SR); ramp = np.linspace(0, 1, f)
mix[:, :f] *= ramp; mix[:, -f:] *= ramp[::-1]
with wave.open('jingle.wav', 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((mix.T * 32767).astype('<i2').tobytes())
print('jingle.wav', LEN / SR, 'seconds; timpani pitches', sorted(TIMP))
