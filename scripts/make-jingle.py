# Global Scope's background theme: melancholy liquid drum & bass. Fast two-step breakbeat with a rolling double
# bass underneath, and something soft and sad floating on top: grand piano, a smooth solo violin, soft strings.
# Every sound is a real recorded instrument (nothing synthesised):
#   VSCO-2-CE (CC0): solo violin, violin/viola/cello sections, double bass (pizzicato + bowed)
#     https://github.com/sgossner/VSCO-2-CE
#   VCSL (CC0): cajon (the kick), modern snare drum, hi-hat, suspended cymbal, Kawai grand piano
#     https://github.com/sgossner/VCSL
# 176 BPM, D minor, 44 bars = 60 seconds, loops seamlessly.
# Run: python3 scripts/make-jingle.py /path/to/VSCO-2-CE /path/to/VCSL   -> jingle.wav (then encode to MP3)
import sys, re, glob, os, wave
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

LIB = sys.argv[1] if len(sys.argv) > 1 else 'VSCO-2-CE'
LIB2 = sys.argv[2] if len(sys.argv) > 2 else 'VCSL'
SR = 44100
BPM = 176
BEAT = 60 / BPM
BAR = 4 * BEAT
BARS = 44
LEN = int(round(BARS * BAR * SR))
TAIL = int(4.0 * SR)
N = LEN + TAIL
rng = np.random.default_rng(7)
MIX = np.zeros((2, N))
VIOL = np.zeros((2, N))   # violin and piano get their own (softened) bus
DRUM = np.zeros((2, N))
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
    with wave.open(path) as w: fr = w.getframerate()
    if fr != SR:
        pos = np.arange(0, x.shape[1] - 1, fr / SR)
        x = np.vstack([np.interp(pos, np.arange(x.shape[1]), x[c]) for c in range(2)])
    env = np.abs(x).max(0)                          # trim the silence before the note starts
    start = int(np.argmax(env > env.max() * 0.02))
    return x[:, max(0, start - 200):]


def load(folder, pick=None, lib=None):
    """{midi: [samples]} for every file in a folder, optionally filtered by a substring (dynamic layer)."""
    out = {}
    for f in sorted(glob.glob(os.path.join(lib or LIB, folder, '*.wav'))):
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
SOLO = load('Strings/Solo Violin/Arco Vib', '_p')
VLN = load('Strings/Violin Section/susVib', '_v1')
VLA = load('Strings/Viola Section/susvib', '_v1')
VC = load('Strings/Cello Section/susvib', '_v1')
CBP = load('Strings/Solo Contrabass/Pizz', '_v3')             # plucked double bass
PNO = load('Chordophones/Zithers/Grand Piano, Kawai/Sustains', '_v2_', lib=LIB2)
def files(lib, *pats): return [read_wav(f) for p in pats for f in sorted(glob.glob(os.path.join(lib, p)))]
KICK = files(LIB2, 'Idiophones/Struck Idiophones/Cajon/Cajon_hit2_pp_*.wav', 'Idiophones/Struck Idiophones/Cajon/Cajon_hit3_mp_*.wav')
SNARE = files(LIB2, 'Membranophones/Struck Membranophones/Snare Drum, Modern 1/Snare2_HitSN_v7_*.wav')
GHOST = files(LIB2, 'Membranophones/Struck Membranophones/Snare Drum, Modern 1/Snare2_HitSN_v3_*.wav')
ROLLS = files(LIB2, 'Membranophones/Struck Membranophones/Snare Drum, Modern 1/Snare2_rollSN_v4_*.wav')
HAT = files(LIB2, 'Idiophones/Struck Idiophones/Hi-Hat Cymbal/HiHat_HitC_v2_*.wav', 'Idiophones/Struck Idiophones/Hi-Hat Cymbal/HiHat_HitC_v3_*.wav')
OHAT = files(LIB2, 'Idiophones/Struck Idiophones/Hi-Hat Cymbal/HiHat_HitO_*.wav')
SWELL = files(LIB2, 'Idiophones/Struck Idiophones/Suspended Cymbal 1/susCymb1_cresc_4s.wav')
for name, b in [('kick', KICK), ('snare', SNARE), ('ghost', GHOST), ('hat', HAT), ('open hat', OHAT), ('swell', SWELL)]:
    if not b: raise SystemExit('missing samples: ' + name)
def hit(bank, length=0.8, tone=None):
    x = bank[rng.integers(len(bank))][:, :int(length * SR)].copy()
    if tone: x = np.vstack([lowpass(x[0], tone), lowpass(x[1], tone)])
    f = min(int(0.02 * SR), x.shape[1]); x[:, -f:] *= np.linspace(1, 0, f)
    return x

# ---------- form and harmony (D minor) ----------
# 0-7 intro (piano, strings, hats) | 8-23 the drop | 24-27 breakdown + crescendo | 28-42 the drop again | 43 breath (loops)
D, F, G, A, Bb, C = 50, 53, 55, 57, 58, 48
CHORD = {'Dm': (D, [0, 3, 7, 10]), 'Bb': (Bb - 12, [0, 4, 7, 11]), 'F': (F, [0, 4, 7, 11]), 'C': (C, [0, 4, 7, 9]),
         'Gm': (G - 12, [0, 3, 7, 10]), 'A': (A - 12, [0, 4, 7, 10])}
LOOP = ['Dm', 'Dm', 'Bb', 'Bb', 'F', 'F', 'C', 'C']              # two bars per chord
BREAK = ['Gm', 'Bb', 'C', 'A']
def part(bar): return 'intro' if bar < 8 else 'drop' if bar < 24 else 'break' if bar < 28 else 'drop2' if bar < 43 else 'end'
def chord(bar): return CHORD[BREAK[bar - 24]] if part(bar) == 'break' else CHORD[LOOP[bar % 8]]

# ---------- drums: the two-step break ----------
for bar in range(BARS):
    p = part(bar)
    full = p in ('drop', 'drop2')
    for s16 in range(16):   # hi-hat on every 16th, the offbeats a touch louder (that rolling DnB shuffle)
        if p == 'end': break
        g = (0.30 if s16 % 4 == 2 else 0.17 if s16 % 2 == 0 else 0.10) * (0.8 if p in ('intro', 'break') else 1)
        if p == 'intro' and bar < 4 and s16 % 2: continue
        add(hit(HAT, 0.25), at(bar, s16 / 4), gain=g, pan=0.3, bus=DRUM)
    if full and bar % 2 == 1: add(hit(OHAT, 0.6), at(bar, 3.5), gain=0.22, pan=0.3, bus=DRUM)
    if not full: continue
    add(hit(KICK, 0.6, 1800), at(bar, 0), gain=1.0, bus=DRUM)
    add(hit(KICK, 0.6, 1800), at(bar, 2.5), gain=0.9, bus=DRUM)
    if bar % 4 == 3: add(hit(KICK, 0.6, 1800), at(bar, 3.25), gain=0.6, bus=DRUM)
    for b in (1, 3): add(hit(SNARE, 0.9), at(bar, b), gain=0.75, pan=0.05, bus=DRUM)
    for g16 in ((1.75, 0.16), (2.25, 0.12), (3.75, 0.14)) if bar % 2 else ((1.75, 0.16), (3.75, 0.14)):   # soft ghost notes
        add(hit(GHOST, 0.4), at(bar, g16[0]), gain=g16[1], pan=0.05, bus=DRUM)
# build into the second drop: snare roll + cymbal swell
if ROLLS:
    r = ROLLS[0]; n = min(r.shape[1], int(2 * BAR * SR))
    add(r[:, :n] * np.linspace(0.1, 1.0, n) ** 1.6, at(26), gain=0.6, pan=0.05, bus=DRUM)
sw = SWELL[0]; add(sw, max(0, at(28) - sw.shape[1]), gain=0.5, bus=DRUM)
sw2 = sw[:, :int(BAR * 2 * SR)]; add(sw2, max(0, at(8) - sw2.shape[1]), gain=0.35, bus=DRUM)   # a smaller swell into the first drop

# ---------- double bass: rolling under the drums ----------
for bar in range(BARS):
    p = part(bar)
    if p in ('intro', 'end') or (p == 'break' and bar < 26): continue
    root = chord(bar)[0]
    while root > 40: root -= 12
    pat = [(0, 0.6), (0.75, 0.3), (1.5, 0.45), (2.5, 0.35), (3.25, 0.5)] if p != 'break' else [(0, 1.8), (2, 1.8)]
    for off, ln in pat:
        m = root + (7 if off == 1.5 and bar % 2 else 0)
        add(note(CBP, m, ln, 1.0, attack=0.002, release=0.15), at(bar, off), gain=0.9, pan=-0.05)

# ---------- soft strings ----------
for bar in range(BARS):
    root, iv = chord(bar); p = part(bar)
    soft = {'intro': 1.5, 'drop': 0.6, 'break': 1.6 + 0.3 * (bar - 24) / 3, 'drop2': 0.8, 'end': 1.3}[p]
    hold = BAR + 0.1
    add(note(VC, root, hold, 0.9, attack=0.4, release=1.0), at(bar), gain=0.35 * soft, pan=-0.35)
    add(note(VLA, root + 12 + iv[1], hold, 0.8, attack=0.5, release=1.0), at(bar), gain=0.26 * soft, pan=0.25)
    add(note(VLA, root + 12 + iv[2], hold, 0.8, attack=0.5, release=1.0), at(bar), gain=0.22 * soft, pan=0.1)

# ---------- grand piano: sad chords in the intro and breakdown, a soft rolling arpeggio in the drops ----------
for bar in range(BARS):
    root, iv = chord(bar); p = part(bar)
    base = root + 12
    tones = [base + i for i in iv] + [base + 12 + iv[0], base + 12 + iv[2]]
    if p in ('intro', 'break', 'end'):
        if bar % 2 == 0 or p == 'break':
            for k, m in enumerate(tones[:4]): add(note(PNO, m, 2 * BAR if p != 'break' else BAR, 0.9, attack=0.0, release=1.5), at(bar, k * 0.06), gain=0.55, pan=-0.1 + 0.07 * k, bus=VIOL)
    else:
        seq = [tones[0], tones[2], tones[4], tones[3], tones[5], tones[3], tones[4], tones[2]]
        for e, m in enumerate(seq): add(note(PNO, m, 0.5, 0.9, attack=0.0, release=0.8), at(bar, e / 2), gain=0.13 if e else 0.16, pan=-0.15 + 0.04 * e, bus=VIOL)

# ---------- the violin: long, smooth, melancholy (original tune) ----------
MEL1 = [(0, 69, 6), (6, 72, 2), (8, 74, 6), (14, 72, 2), (16, 72, 4), (20, 69, 4), (24, 67, 6), (30, 69, 2)]   # 8 bars
MEL2 = [(0, 77, 6), (6, 76, 2), (8, 74, 8), (16, 72, 4), (20, 76, 4), (24, 79, 6), (30, 76, 2)]
def play(mel, bar0, gain, inst=None, up=0, pan=0.05):
    for off, m, ln in mel:
        add(note(inst or SOLO, m + up, ln * BEAT + 0.15, 1.0, attack=0.3, release=1.0), at(bar0, off), gain=gain, pan=pan, bus=VIOL)
add(note(SOLO, 69, 4 * BAR, 0.8, attack=1.0, release=1.5), at(4), gain=0.4, pan=0.05, bus=VIOL)
play(MEL1, 8, 0.26); play(MEL2, 16, 0.27)
for i, m in enumerate([74, 77, 79, 81]):     # breakdown: climbing, growing louder
    add(note(SOLO, m, BAR + 0.15, 1.0, attack=0.4, release=1.0), at(24 + i), gain=0.4 + 0.08 * i, pan=0.05, bus=VIOL)
    add(note(VLN, m - 12, BAR + 0.15, 0.9, attack=0.4, release=1.0), at(24 + i), gain=0.15 + 0.07 * i, pan=-0.15, bus=VIOL)
play(MEL2, 28, 0.30); play(MEL2, 28, 0.10, inst=VLN, up=-12, pan=-0.2)
play(MEL1[:6], 36, 0.24)
add(note(SOLO, 69, 2 * BAR, 0.8, attack=0.5, release=1.5), at(41), gain=0.35, pan=0.05, bus=VIOL)
# ---------- loop seam, room, level ----------
# violin and piano: a gentle top-end roll-off so they're smooth, never edgy; drums slightly tucked back
VIOL = np.vstack([lowpass(VIOL[0], 6500), lowpass(VIOL[1], 6500)])
MIX += VIOL + DRUM * 0.85
# the overall rise and fall: quiet intro, building, the peak, and back down to where the loop starts
bars = np.arange(N) / SR / BAR
curve = np.interp(bars, [0, 8, 24, 27.9, 28, 42, 44, 60], [0.8, 0.9, 0.9, 1.0, 1.0, 0.95, 0.8, 0.8])
MIX *= curve
mix = MIX[:, :LEN].copy()
mix[:, :TAIL] += MIX[:, LEN:LEN + TAIL]          # the end's ring-out flows into the start
ir_n = int(1.8 * SR)
ir = rng.standard_normal((2, ir_n)) * np.exp(-np.arange(ir_n) / SR * 3.2)
ir = np.vstack([lowpass(ir[0], 5000), lowpass(ir[1], 5000)]) * 0.012
wet = np.vstack([fftconvolve(np.concatenate([mix[c, -ir_n:], mix[c]]), ir[c])[ir_n:ir_n + LEN] for c in range(2)])
mix = highpass(mix + wet * 0.5, 35)
peak = np.max(np.abs(mix))
mix = np.tanh(mix / peak * 1.7) / np.tanh(1.7) * 0.93
f = int(0.008 * SR); ramp = np.linspace(0, 1, f)
mix[:, :f] *= ramp; mix[:, -f:] *= ramp[::-1]
with wave.open('jingle.wav', 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((mix.T * 32767).astype('<i2').tobytes())
print('jingle.wav', LEN / SR, 'seconds')
