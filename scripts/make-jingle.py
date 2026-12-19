# Global Scope's background theme: an upbeat, repeating news beat under a smooth, melancholy solo violin,
# building to a crescendo and settling back so it loops. Every sound is a real recorded instrument:
# solo violin, violin/viola/cello sections, double bass, bass drum, snare drum, shaker, woodblock, timpani
# and suspended cymbal. Nothing is synthesised.
# Samples: VS Chamber Orchestra Community Edition (VSCO-2-CE, CC0 public domain), https://github.com/sgossner/VSCO-2-CE
# 120 BPM, D minor, 30 bars = 60 seconds, loops seamlessly.
# Run: python3 scripts/make-jingle.py /path/to/VSCO-2-CE   -> jingle.wav (then encode to MP3)
import sys, re, glob, os, wave
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

LIB = sys.argv[1] if len(sys.argv) > 1 else 'VSCO-2-CE'
SR = 44100
BPM = 120
BEAT = 60 / BPM
BAR = 4 * BEAT
BARS = 30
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
    with wave.open(path) as w: fr = w.getframerate()
    if fr != SR:
        pos = np.arange(0, x.shape[1] - 1, fr / SR)
        x = np.vstack([np.interp(pos, np.arange(x.shape[1]), x[c]) for c in range(2)])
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
VC_SP = load('Strings/Cello Section/spic', '_v1')          # short bouncing bow strokes: the driving news pulse
CB_SP = load('Strings/Solo Contrabass/Spic', '_v1')
def files(*pats): return [read_wav(f) for p in pats for f in sorted(glob.glob(os.path.join(LIB, p)))]
BD = files('VSCO 1 Percussion/drums/bass/bdrum_muted_mp_*.wav', 'VSCO 1 Percussion/drums/bass/bdrum_muted_mf_*.wav')   # bass drum, damped: a tight kick
SN = files('Percussion/Snare2-HitSN_v3_*.wav')             # snare drum, soft
SNR = files('Percussion/Snare2-rollSN_v3_*.wav')           # snare roll into the peak
SHK = files("VSCO 1 Percussion/varWood/Camo's Shaker/shake*.wav")
WB = files('VSCO 1 Percussion/varWood/wood_click_pp_*.wav', 'VSCO 1 Percussion/varWood/wood_click_mp.wav')   # woodblock: the ticking news clock
CYM = files('VSCO 1 Percussion/varMetal/Cymbals/susp/susp_hit_softmall_roll2_cresc.wav')
CRASH = files('Percussion/cymbal-crash1_mf*.wav')
ROLL = files('Percussion/Timpani/Rolls/*Roll_v3*.wav')
TIMP = {}
for f in sorted(glob.glob(os.path.join(LIB, 'Percussion/Timpani/Timpani*_Hit_v3_rr1_Sum.wav'))):
    x = read_wav(f)
    seg = x[0, int(0.05 * SR):int(0.8 * SR)]
    spec = np.abs(np.fft.rfft(seg * np.hanning(len(seg))))
    fr = np.fft.rfftfreq(len(seg), 1 / SR)
    band = (fr > 50) & (fr < 220)
    TIMP[int(round(69 + 12 * np.log2(fr[band][np.argmax(spec[band])] / 440)))] = [x]
for name, b in [('bass drum', BD), ('snare', SN), ('shaker', SHK), ('woodblock', WB), ('cymbal', CYM), ('crash', CRASH)]:
    if not b: raise SystemExit('missing samples: ' + name)
def hit(bank, length=1.5):
    x = bank[rng.integers(len(bank))][:, :int(length * SR)].copy()
    f = min(int(0.03 * SR), x.shape[1]); x[:, -f:] *= np.linspace(1, 0, f)
    return x

# ---------- form and harmony (D minor) ----------
# bars 0-3 intro | 4-11 the beat + the violin theme | 12-17 crescendo | 18-25 the peak | 26-29 settles (loops to the intro)
D, F, G, A, Bb, C = 50, 53, 55, 57, 58, 48
CHORD = {'Dm': (D, [0, 3, 7]), 'Bb': (Bb - 12, [0, 4, 7]), 'F': (F, [0, 4, 7]), 'C': (C, [0, 4, 7]),
         'Gm': (G - 12, [0, 3, 7]), 'A': (A - 12, [0, 4, 7])}
PROG = ['Dm', 'Bb', 'F', 'C', 'Gm', 'Bb', 'A', 'Dm']
CRESC = ['Gm', 'Bb', 'Bb', 'C', 'A', 'A']
def part(bar): return 'intro' if bar < 4 else 'theme' if bar < 12 else 'cresc' if bar < 18 else 'peak' if bar < 26 else 'end'
def chord(bar):
    p = part(bar)
    if p == 'intro': return CHORD[PROG[bar]]
    if p == 'theme': return CHORD[PROG[bar - 4]]
    if p == 'cresc': return CHORD[CRESC[bar - 12]]
    if p == 'peak': return CHORD[PROG[bar - 18]]
    return CHORD[PROG[4 + bar - 26]]

# ---------- the news beat: the same quick pattern all the way through ----------
for bar in range(BARS):
    p, root = part(bar), chord(bar)[0]
    while root > 50: root -= 12
    for s16 in range(16):          # woodblock ticking the news clock
        on = s16 % 4 == 0
        add(hit(WB, 0.3), at(bar, s16 / 4), gain=(0.30 if on else 0.13) * (0.8 if p == 'intro' else 1), pan=0.3 if s16 % 2 else -0.3)
    for e in range(8):             # cellos and bass, short bouncing strokes on every 8th
        g = 0.45 if p == 'intro' else 0.7
        add(note(VC_SP, root + (12 if e % 4 == 3 else 0), 0.16, 1.0, attack=0.004, release=0.12), at(bar, e / 2), gain=g, pan=-0.3)
        if p != 'intro': add(note(CB_SP, root - 12, 0.16, 1.0, attack=0.004, release=0.12), at(bar, e / 2), gain=0.45 * g)
    if bar == BARS - 1: continue                # the last bar breathes before the loop starts again
    for e in range(8): add(hit(SHK, 0.25), at(bar, e / 2), gain=0.20 if e % 2 else 0.13, pan=0.35)
    if p == 'intro' and bar < 2: continue
    for b in (0, 2): add(hit(BD), at(bar, b), gain=0.9)
    add(hit(BD), at(bar, 2.5), gain=0.55)
    if p == 'intro': continue
    for b in (1, 3): add(hit(SN), at(bar, b), gain=0.42, pan=0.05)
SNR and add(SNR[0][:, :int(BAR * SR)] * np.linspace(0.2, 1.0, int(BAR * SR)) ** 1.5, at(17), gain=0.5, pan=0.05)

# ---------- soft string bed: long held chords ----------
for bar in range(BARS):
    root, iv = chord(bar)
    p = part(bar)
    soft = {'intro': 0.5, 'theme': 0.75, 'cresc': 0.75 + 0.35 * (bar - 12) / 5, 'peak': 1.05, 'end': 0.75 - 0.25 * (bar - 26) / 3}[p]
    hold = BAR + 0.15
    add(note(VC, root, hold, 0.9, attack=0.4, release=1.2), at(bar), gain=0.45 * soft, pan=-0.35)
    add(note(VLA, root + 12 + iv[1], hold, 0.8, attack=0.5, release=1.2), at(bar), gain=0.32 * soft, pan=0.25)
    add(note(VLA, root + 12 + iv[2], hold, 0.8, attack=0.5, release=1.2), at(bar), gain=0.27 * soft, pan=0.1)
    if p != 'intro': add(note(CB, root - 12, hold, 0.9, attack=0.3, release=1.0), at(bar), gain=0.30 * soft)

# ---------- the crescendo: timpani roll and the suspended cymbal swelling into the peak, then the hits ----------
def timp(midi, vel=1.0):
    keys = np.array(list(TIMP)); k = int(keys[np.argmin(np.abs(keys - midi))])
    return note(TIMP, midi if abs(midi - k) <= 5 else k, 2.5, vel, attack=0.0, release=1.5)
if ROLL:
    r = ROLL[0]; n = min(r.shape[1], int(4 * BAR * SR))
    add(r[:, :n] * np.linspace(0.05, 1.0, n) ** 2, at(14), gain=0.55)
c = CYM[0]; L = c.shape[1]; start = at(18) - L
if start > 0: add(c, start, gain=0.45)
else: add(c[:, -start:], 0, gain=0.45)
add(hit(CRASH, 3.0), at(18), gain=0.35)
for bar in range(18, 26):
    root = chord(bar)[0] - 12
    while root > 50: root -= 12
    while root < 38: root += 12
    add(timp(root, 1.0), at(bar), gain=0.5 if bar > 18 else 0.75)

# ---------- the violin: long, smooth, melancholy lines (original tune) ----------
THEME_A = [(0, 69, 2), (2, 74, 2), (4, 77, 4), (8, 76, 3), (11, 74, 1), (12, 76, 4),
           (16, 74, 2), (18, 70, 2), (20, 74, 2), (22, 77, 2), (24, 76, 3), (27, 73, 1), (28, 74, 4)]
THEME_B = [(0, 81, 4), (4, 79, 2), (6, 77, 2), (8, 77, 2), (10, 76, 2), (12, 79, 4),
           (16, 79, 2), (18, 77, 2), (20, 74, 4), (24, 76, 2), (26, 73, 2), (28, 74, 4)]
def play(theme, start_bar, gain, inst=None, up=0, pan=0.05, skip=0):
    for off, m, ln in theme:
        if off < skip: continue
        dur = ln * BEAT + 0.18                        # each note flows into the next (legato)
        add(note(inst or SOLO, m + up, dur, 1.0, attack=0.35, release=1.2), at(start_bar, off - skip), gain=gain, pan=pan, bus=VIOL)
add(note(SOLO, 74, 2 * BAR + 0.2, 0.8, attack=0.8, release=1.5), at(2), gain=0.16, pan=0.05, bus=VIOL)   # intro: one long, quiet note
play(THEME_A, 4, 0.30)
for i, (m, sec_m) in enumerate(zip([74, 77, 77, 79, 81, 81], [67, 70, 72, 72, 76, 73])):   # climbing, growing louder
    g = 0.22 + 0.16 * i / 5
    if i in (0, 1, 3, 4): add(note(SOLO, m, (2 if i in (1, 4) else 1) * BAR + 0.2, 1.0, attack=0.6, release=1.2), at(12 + i), gain=g, pan=0.05, bus=VIOL)
    add(note(VLN, sec_m, BAR + 0.2, 0.9, attack=0.5, release=1.0), at(12 + i), gain=0.06 + 0.16 * i / 5, pan=-0.15, bus=VIOL)
play(THEME_B, 18, 0.34)                          # the peak: the high theme, with the violins underneath
play(THEME_B, 18, 0.13, inst=VLN, up=-12, pan=-0.2)
play(THEME_A, 26, 0.24, skip=16)                 # settling back down: the theme's last line
# ---------- loop seam, room, level ----------
# the violins: a gentle top-end roll-off so they're smooth, never edgy
VIOL = np.vstack([lowpass(VIOL[0], 6000), lowpass(VIOL[1], 6000)])
MIX += VIOL
# the overall rise and fall: quiet intro, building, the peak, and back down to where the loop starts
bars = np.arange(N) / SR / BAR
curve = np.interp(bars, [0, 4, 12, 17.5, 18, 26, 29, 30, 40], [0.75, 0.66, 0.66, 1.0, 1.0, 0.92, 0.66, 0.75, 0.75])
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
