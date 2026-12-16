# Composes and renders Global Scope's original background theme.
# In the style of a big international newsroom intro: ticking time pips, driving
# string ostinato, timpani, booming hits and a bold brass melody. All original music.
# 120 BPM, D minor, 48 bars = 96 seconds, built to loop seamlessly.
# Run: python3 scripts/make-jingle.py   -> jingle.wav (then encode to MP3)
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

SR = 44100
BPM = 120
BEAT = 60 / BPM
BAR = 4 * BEAT
BARS = 48
LEN = int(round(BARS * BAR * SR))
TAIL = int(3.0 * SR)
N = LEN + TAIL
rng = np.random.default_rng(7)
L = np.zeros(N); R = np.zeros(N)


def mtof(m): return 440.0 * 2 ** ((m - 69) / 12)
def at(bar, beat=0.0): return int(round((bar * 4 + beat) * BEAT * SR))


def adsr(n, a, d, s, r):
    a, d, r = int(a * SR), int(d * SR), int(r * SR)
    h = max(n - a - d - r, 0)
    e = np.concatenate([np.linspace(0, 1, a, endpoint=False), np.linspace(1, s, d, endpoint=False), np.full(h, s), np.linspace(s, 0, r)])
    return e[:n] if len(e) >= n else np.pad(e, (0, n - len(e)))


def add(sig, start, pan=0.0, gain=1.0):
    if start >= N: return
    sig = sig[:N - start] * gain
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    L[start:start + len(sig)] += sig * l
    R[start:start + len(sig)] += sig * r


def saw(f, n, harm=14, detune=0.0, bright=1.0):
    t = np.arange(n) / SR
    out = np.zeros(n)
    for k in range(1, harm + 1):
        if f * k > 15000: break
        out += np.sin(2 * np.pi * f * k * (1 + detune) * t + k) / k * np.exp(-k / (6 * bright))
    return out


def lowpass(x, fc, order=2):
    return sosfilt(butter(order, fc / (SR / 2), 'low', output='sos'), x)


def highpass(x, fc, order=2):
    return sosfilt(butter(order, fc / (SR / 2), 'high', output='sos'), x)


# ---------- instruments ----------
def pip(freq, dur=0.055, vel=1.0):
    n = int(dur * SR); t = np.arange(n) / SR
    return np.sin(2 * np.pi * freq * t) * adsr(n, 0.002, 0.01, 0.8, 0.03) * vel


def string_note(m, dur, vel=1.0):
    n = int(dur * SR); f = mtof(m)
    x = sum(saw(f, n, 12, d, 0.8) for d in (-0.004, 0.0, 0.005)) / 3
    return lowpass(x, 3800) * adsr(n, 0.004, 0.06, 0.55, 0.05) * vel


def pad(ms, dur, vel=1.0):
    n = int(dur * SR)
    x = sum(saw(mtof(m), n, 8, d, 0.6) for m in ms for d in (-0.006, 0.006)) / (2 * len(ms))
    return lowpass(x, 1800) * adsr(n, 1.2, 0.5, 0.8, 1.5) * vel


def brass(m, dur, vel=1.0):
    n = int(dur * SR); t = np.arange(n) / SR; f = mtof(m)
    vib = 1 + 0.004 * np.sin(2 * np.pi * 5.2 * t) * np.clip(t / 0.4, 0, 1)
    swell = np.clip(t / 0.12, 0, 1)
    out = np.zeros(n)
    for k in range(1, 16):
        if f * k > 12000: break
        amp = np.exp(-k / (2.2 + 4.5 * swell)) / k ** 0.6
        out += amp * np.sin(2 * np.pi * f * k * np.cumsum(vib) / SR)
    out = out + 0.5 * np.roll(out, int(0.011 * SR))   # a second player, slightly behind
    return lowpass(out, 5000) * adsr(n, 0.04, 0.15, 0.75, 0.18) * vel


def bell(m, dur=1.6, vel=1.0):
    """Bright FM bell / glockenspiel."""
    n = int(dur * SR); t = np.arange(n) / SR; f = mtof(m)
    index = 2.2 * np.exp(-t * 6)
    x = np.sin(2 * np.pi * f * t + index * np.sin(2 * np.pi * f * 3.5 * t))
    x += 0.35 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t * 4)
    return x * np.exp(-t * 2.8) * adsr(n, 0.002, 0.05, 1.0, 0.05) * vel


def lead_strings(m, dur, vel=1.0):
    """Warm legato violins with gentle vibrato."""
    n = int(dur * SR); t = np.arange(n) / SR; f = mtof(m)
    vib = 1 + 0.0035 * np.sin(2 * np.pi * 5.5 * t) * np.clip((t - 0.15) / 0.3, 0, 1)
    out = np.zeros(n)
    for d in (-0.005, 0.0, 0.004, 0.009):
        ph = 2 * np.pi * f * (1 + d) * np.cumsum(vib) / SR
        for k in range(1, 10):
            if f * k > 9000: break
            out += np.sin(k * ph + k * 1.7 + d * 300) / k ** 1.3
    out = lowpass(out / 4, 3200)
    return out * adsr(n, 0.09, 0.2, 0.85, 0.25) * vel


def solo_violin(notes, vel=1.0):
    """One expressive solo violin line: notes = [(start_sec, midi, dur_sec)], with slides between notes."""
    end = max(t0 + d for t0, _, d in notes) + 0.4
    n = int(end * SR); t = np.arange(n) / SR
    pitch = np.full(n, mtof(notes[0][1])); amp = np.zeros(n)
    for i, (t0, m, d) in enumerate(notes):
        a, b = int(t0 * SR), int(min(end, t0 + d + 0.12) * SR)
        f = mtof(m)
        prev = mtof(notes[i - 1][1]) if i else f
        glide = int(0.06 * SR)
        seg = np.full(b - a, f)
        g = min(glide, b - a); seg[:g] = np.geomspace(prev, f, g) if g > 1 else f
        pitch[a:b] = seg
        env = adsr(b - a, 0.07, 0.25, 0.85, 0.12) * (0.85 + 0.15 * np.sin(np.linspace(0, np.pi, b - a)))
        amp[a:b] = np.maximum(amp[a:b], env)
    vib_depth = 0.006 * np.clip(np.convolve(amp, np.ones(int(0.25 * SR)) / int(0.25 * SR), 'same'), 0, 1)
    pitch = pitch * (1 + vib_depth * np.sin(2 * np.pi * 5.6 * t))
    ph = 2 * np.pi * np.cumsum(pitch) / SR
    out = np.zeros(n)
    for k in range(1, 18):   # bright, singing violin tone with a bowed edge
        out += np.sin(k * ph + k * 0.9) * (1 / k ** 1.05) * (1.0 if k < 6 else 0.6)
    bow = lowpass(highpass(rng.standard_normal(n), 2500), 7000) * 0.02
    out = lowpass(out, 6500) + bow
    body = fftconvolve(out, np.exp(-np.arange(int(0.03 * SR)) / (0.006 * SR)) * rng.standard_normal(int(0.03 * SR)) * 0.08)[:n]
    return (out + body) * amp * vel


def pluck(m, dur=0.5, vel=1.0):
    """Short piano-like pluck for the answering hits."""
    n = int(dur * SR); t = np.arange(n) / SR; f = mtof(m)
    x = sum(np.sin(2 * np.pi * f * k * t) * np.exp(-t * (3 + 2.5 * k)) / k for k in range(1, 8))
    return x * adsr(n, 0.002, 0.02, 1.0, 0.05) * vel


def timpani(m, vel=1.0, dur=1.4):
    n = int(dur * SR); t = np.arange(n) / SR
    f = mtof(m) * (1 + 0.12 * np.exp(-t * 30))
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 3.2)
    body += 0.4 * np.sin(2 * np.pi * np.cumsum(f * 1.5) / SR) * np.exp(-t * 6)
    hit = lowpass(rng.standard_normal(n), 900) * np.exp(-t * 40) * 0.6
    return (body + hit) * vel


def boom(vel=1.0, dur=2.5):
    n = int(dur * SR); t = np.arange(n) / SR
    f = 55 * (1 + 1.5 * np.exp(-t * 18))
    sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 1.6)
    crash = highpass(rng.standard_normal(n), 3000) * np.exp(-t * 2.2) * 0.25
    return (sub + crash) * vel


def riser(dur, vel=1.0):
    n = int(dur * SR); t = np.arange(n) / SR
    x = rng.standard_normal(n)
    x = sosfilt(butter(2, [300 / (SR / 2), 7000 / (SR / 2)], 'band', output='sos'), x)
    return x * (t / dur) ** 2.5 * vel * 0.35


# ---------- harmony ----------
# D minor: i - VI - III - VII, then iv - VI - i - V
PROG_A = [(38, [50, 53, 57]), (34, [46, 50, 53]), (41, [53, 57, 60]), (36, [48, 52, 55])]   # Dm Bb F C
PROG_B = [(43, [55, 58, 62]), (34, [46, 50, 53]), (38, [50, 53, 57]), (33, [45, 49, 52])]   # Gm Bb Dm A
def chord_at(bar):
    sec = bar // 8
    prog = PROG_B if sec in (3, 5) else PROG_A
    return prog[bar % 4]

# sections (8 bars each): 0 intro build, 1 groove, 2 brass theme, 3 breakdown, 4 full theme, 5 groove & lead back
def section(bar): return bar // 8

# ---------- time pips: every 16th, accented on the beat (the ticking-clock feel) ----------
for bar in range(BARS):
    sec = section(bar)
    for s16 in range(16):
        beat = s16 / 4
        on_beat = s16 % 4 == 0
        if sec == 3 and not on_beat: continue           # breakdown: only the beat ticks
        vel = 0.55 if on_beat else 0.22
        if s16 == 0: vel = 0.75
        freq = 1568.0 if on_beat else 1175.0             # G6 / D6
        add(pip(freq, vel=vel), at(bar, beat), pan=0.25 if s16 % 2 else -0.25, gain=0.32)

# ---------- driving string ostinato (16ths) ----------
PATTERN = [0, 12, 7, 12, 0, 12, 7, 15, 0, 12, 7, 12, 0, 10, 7, 12]
for bar in range(BARS):
    sec = section(bar)
    if sec == 0 and bar < 4: continue
    if sec == 3 and bar % 8 < 6: continue
    root, _ = chord_at(bar)
    base = root + 12
    for s16, iv in enumerate(PATTERN):
        vel = 0.85 if s16 % 4 == 0 else 0.6
        add(string_note(base + iv, BEAT / 4 * 0.95, vel), at(bar, s16 / 4), pan=-0.35, gain=0.22)
        if sec in (2, 4):
            add(string_note(base + 12 + iv, BEAT / 4 * 0.9, vel * 0.7), at(bar, s16 / 4), pan=0.35, gain=0.13)

# ---------- pads under everything ----------
for bar in range(0, BARS, 2):
    _, ch = chord_at(bar)
    add(pad(ch + [ch[0] - 12], 2 * BAR + 1.0, 1.0), at(bar), gain=0.18 if section(bar) != 3 else 0.28)

# ---------- low end: timpani and booms ----------
for bar in range(BARS):
    sec = section(bar)
    root, _ = chord_at(bar)
    if sec == 0 and bar < 4:
        if bar % 2 == 0: add(timpani(root, 0.7), at(bar), gain=0.5)
        continue
    if sec == 3:
        if bar % 2 == 0: add(timpani(root, 0.8), at(bar), gain=0.5)
        continue
    add(timpani(root, 1.0), at(bar, 0), gain=0.55)
    add(timpani(root, 0.6), at(bar, 1.5), gain=0.45)
    add(timpani(root + 7, 0.7), at(bar, 2.5), gain=0.4)
    if bar % 4 == 3: add(timpani(root, 0.8), at(bar, 3.5), gain=0.45)
for b in (4, 16, 32, 40): add(boom(1.0), at(b), gain=0.55)
for b in (4, 16, 32): add(riser(BAR * 1.0), at(b - 1), gain=1.0)

# ---------- theme (original melody): a solo violin sings it, the string section underneath ----------
# (beat offset, MIDI note, length in beats)
THEME = [
    (0, 62, 1.5), (1.5, 69, 0.5), (2, 65, 1), (3, 67, 1),
    (4, 69, 2.5), (6.5, 67, 0.5), (7, 65, 1),
    (8, 62, 1.5), (9.5, 72, 0.5), (10, 70, 1), (11, 69, 1),
    (12, 67, 1.5), (13.5, 65, 0.5), (14, 64, 2),
]
for start in (16, 20, 32, 36):
    up = 12 if start >= 32 else 0
    line = [(off * BEAT, m + up, ln * BEAT * 1.02) for off, m, ln in THEME]
    add(solo_violin(line, 0.9), at(start), pan=0.0, gain=0.30)
    for off, m, ln in THEME:   # section strings an octave below, softly
        add(lead_strings(m + up - 12, ln * BEAT * 1.02, 0.7), at(start, off), pan=-0.2, gain=0.18)
# answering phrases in the groove sections: short violin figures (no chimes)
ANSWER = [(0, 0, 0.5), (0.5, 3, 0.5), (1.0, 7, 1.0)]
for bar in list(range(8, 16)) + list(range(40, 48)):
    if bar % 2 == 1:
        root, ch = chord_at(bar)
        line = [(o * BEAT, ch[0] + 12 + iv, ln * BEAT) for o, iv, ln in ANSWER]
        add(solo_violin(line, 0.7), at(bar, 2), pan=0.25, gain=0.16)

# ---------- loop seam: fade the very start in under the tail of the end ----------
mix = np.stack([L, R])
tail = mix[:, LEN:]
mix = mix[:, :LEN]
mix[:, :tail.shape[1]] += tail
# room reverb
ir_n = int(1.6 * SR)
ir = rng.standard_normal(ir_n) * np.exp(-np.arange(ir_n) / SR * 4.0)
ir = lowpass(ir, 6000) * 0.02
wet = np.stack([fftconvolve(mix[0], ir)[:LEN], fftconvolve(mix[1], ir[::-1].copy())[:LEN]])
mix = mix + wet * 0.6
mix = highpass(mix, 30)
# gentle limiter and normalise
peak = np.max(np.abs(mix))
mix = np.tanh(mix / peak * 1.4) / np.tanh(1.4) * 0.92
# 8 ms fades at both ends so the loop point never clicks
f = int(0.008 * SR); ramp = np.linspace(0, 1, f)
mix[:, :f] *= ramp; mix[:, -f:] *= ramp[::-1]
import wave
with wave.open('jingle.wav', 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((mix.T * 32767).astype('<i2').tobytes())
print('jingle.wav', LEN / SR, 'seconds')
