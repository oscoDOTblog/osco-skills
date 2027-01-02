"""Sound for the film: effects and an optional music bed, computed from scratch with NumPy.

Each effect is a function of (duration, options) that returns mono samples. scenes.js places them with cue().
"""
import wave
from functools import lru_cache

import numpy as np

SR = 48000
RNG = np.random.default_rng(7)


def T(d):
    return np.arange(max(1, int(d * SR))) / SR


def noise(d):
    return RNG.standard_normal(len(T(d)))


def band(x, lo=None, hi=None):
    f = np.fft.rfftfreq(len(x), 1 / SR)
    g = np.ones(len(f))
    if lo:
        g *= 1 / np.sqrt(1 + (lo / np.maximum(f, 1e-3)) ** 4)
    if hi:
        g *= 1 / np.sqrt(1 + (f / hi) ** 4)
    return np.fft.irfft(np.fft.rfft(x) * g, len(x))


def fade(x, a=.05, b=.1):
    x = x.copy()
    a, b = min(int(a * SR), len(x) // 2), min(int(b * SR), len(x) // 2)
    if a:
        x[:a] *= np.linspace(0, 1, a)
    if b:
        x[-b:] *= np.linspace(1, 0, b)
    return x


def norm(x):
    return x / (np.abs(x).max() + 1e-9)


sin = lambda p: np.sin(2 * np.pi * p)


def paper(d, o):
    t = T(.09)
    return band(noise(.09), 900, 5200) / 1.5 * np.exp(-t * 48) + .5 * sin(150 * t) * np.exp(-t * 60)


def thump(d, o):
    t = T(.28)
    return sin(62 * t + 66 * (1 - np.exp(-t * 28)) / 28) * np.exp(-t * 17) + .15 * band(noise(.28), 500, 2500) * np.exp(-t * 70)


def tick(d, o):
    t = T(.05)
    return sin(o.get("pitch", 1500) * t) * np.exp(-t * 130) + .2 * band(noise(.05), 3000) * np.exp(-t * 220)


def bubble(d, o):
    t, f = T(.08), o.get("pitch", 400)
    return sin(f * t + f * 3.2 * t * t) * np.sin(np.pi * t / .08) ** 1.3


def drain(d, o):
    d = d or 1.5
    x = .8 * norm(band(noise(d), 160, 900) * (1 + .7 * sin(9 * T(d))))
    for u in np.sort(RNG.random(int(28 * d))):
        b = bubble(0, {"pitch": RNG.uniform(180, 520) * (1 + .8 * u)})
        i = int(u * max(0, len(x) - len(b)))
        x[i:i + len(b)] += .7 * b[:len(x) - i]
    return fade(x, .12, .2)


def surf(d, o):
    d = d or 3
    return fade(band(noise(d), None, 1400) + .5 * band(noise(d), 1500, 6000)) * np.exp(-((T(d) - d / 2) / (d / 4)) ** 2)


def rain(d, o):
    return fade(band(noise(d or 2), 1200) + .4 * band(noise(d or 2), 300, 900), .06, .16)


def wind(d, o):
    d = d or 3
    return fade(band(noise(d), 260, 620) * (1 + .6 * sin(.45 * T(d))), min(.7, d / 3), min(.4, d / 3))


def tap(d, o):
    return fade(band(noise(d or 1), 700, 4200), .04, .3)


def whoosh(d, o):
    d = d or .4
    return band(noise(d), 500, 2600) * np.sin(np.pi * T(d) / d) ** 2


def rustle(d, o):
    return fade(band(noise(.07), 2500, 7000), .01, .04)


def squeak(d, o):
    t = T(.5)
    return fade(sin(760 * t + 240 * t * t + .5 * sin(31 * t)) * (1 + .5 * sin(17 * t)), .05, .15)


def drip(d, o):
    t = T(.22)
    return sin(900 * t + 1500 * t * t) * np.exp(-t * 26)


def roll(d, o):
    d = d or 1.5
    x = .8 * band(noise(d), None, 950) + .18 * band(noise(d), 1800, 3600)
    return fade(x * (.55 + .45 * np.cos(2 * np.pi * T(d) / d)) * (1 + .35 * sin(23 * T(d))), .12, .25)


def creak(d, o):
    d = d or .75
    t = T(d)
    f = 170 + 70 * np.sin(np.pi * t / d) + 14 * sin(6 * t)
    return fade(band(np.sign(sin(np.cumsum(f) / SR * .32)) * (1 + .5 * noise(d)), 380, 1900), .08, .25)


def clack(d, o):
    x, h = np.zeros(len(T(.4))), .8 * norm(thump(0, {}))
    x[:len(h)] += h
    for at, g in ((0, .8), (.1, .4)):
        t = T(.12)
        i = int(at * SR)
        x[i:i + len(t)] += g * norm(band(noise(.12), 900, 3200) * np.exp(-t * 55))
    return x


FX = {f.__name__: f for f in (paper, thump, tick, bubble, drain, surf, rain, wind, tap, whoosh, rustle, squeak,
                              drip, roll, creak, clack)}


# A plucked string (Karplus-Strong). The fractional delay keeps it in tune.
@lru_cache(None)
def pluck(note, d, bright):
    n, freq = int(d * SR), 440 * 2 ** ((note - 69) / 12)
    period = SR / freq
    size = int(period - .5)
    fr = period - .5 - size
    y = np.zeros(n + size + 3)
    y[:size + 2] = band(np.random.default_rng(note).uniform(-1, 1, 4096), None, 2000 + 5000 * bright)[:size + 2]
    dec = .9965 ** (1 if freq > 150 else .7)
    for i in range(size + 2, n + size + 2):
        y[i] = dec * ((1 - fr) * .5 * (y[i - size] + y[i - size - 1]) + fr * .5 * (y[i - size - 1] + y[i - size - 2]))
    return norm(fade(y[size + 2:size + 2 + n], .001, .08))


def put(buf, t, x, gain=1, pan=0, pan_to=None):
    i = max(0, int(t * SR))
    n = min(len(x), len(buf) - i)
    if n <= 0:
        return
    p = np.full(n, pan) if pan_to is None else np.linspace(pan, pan_to, n)
    buf[i:i + n, 0] += x[:n] * gain * np.sqrt(1 - p)
    buf[i:i + n, 1] += x[:n] * gain * np.sqrt(1 + p)


def music_bed(m, size):
    buf, beat, t, k, end = np.zeros((size, 2)), 60 / m["bpm"], 0.0, 0, m["end"]
    while t < end:
        root, chord = m["bars"][k % len(m["bars"])]
        for q, step in ((0, 0), (1.5, 7), (2, 0), (3, 7 if k % 2 else 12)):
            if t + q * beat < end:
                put(buf, t + q * beat, pluck(root + step, .75, .25), .5)
        if t > m.get("melodyFrom", 0) - .1 and not any(a < t < b for a, b in m.get("rest", [])):
            for q in range(8):
                u = t + q * .5 * beat
                if u < end:
                    note = chord[(0, 2, 1, 2, 0, 1, 2, 1)[q]] + (12 if q == 3 and k % 2 else 0)
                    put(buf, u, pluck(note, .5, .45), .17 if q % 2 else .22, .3 if q % 2 else -.3)
            for q in (1, 3):
                if t + q * beat < end:
                    put(buf, t + q * beat, norm(band(noise(.09), 2500, 8000) * np.exp(-T(.09) * 45)), .1)
        t += 4 * beat
        k += 1
    if m.get("last"):
        for i, note in enumerate(m["last"]):
            put(buf, m["lastChord"], pluck(note, 2.4, .4), .32, (0, -.2, .2, -.3, .3, 0)[i % 6])
    for delay, g in ((.11, .22), (.19, .12)):
        i = int(delay * SR)
        buf[i:] += buf[:-i][:, ::-1] * g
    return buf


def smooth(x, secs):
    """Centred moving average, any length."""
    k = max(1, int(secs * SR)) | 1
    c = np.cumsum(np.pad(x, (k // 2 + 1, k // 2)))
    return (c[k:] - c[:-k]) / k


def mix(voice, cues, music, total):
    """Returns the mix and its three stems, all stereo. Effects and music dip under the voice."""
    n = int(total * SR)
    vo, fx = np.zeros((n, 2)), np.zeros((n, 2))
    if voice is not None:
        v = band(voice, 75)[:n]
        vo[:len(v)] = v[:, None]
    for c in cues:
        if c["fx"] not in FX:
            raise SystemExit(f"error: unknown effect '{c['fx']}'. Choose from: {', '.join(FX)}")
        put(fx, c["t"], norm(FX[c["fx"]](c.get("dur"), c)), c.get("gain", .2), c.get("pan", 0), c.get("panTo"))
    mu = music_bed(music, n) if music else np.zeros((n, 2))
    if music:
        mu *= .028 * music.get("level", 1) / (np.sqrt((mu ** 2).mean()) + 1e-9)
    duck = smooth(1 - np.clip(smooth(np.abs(vo[:, 0]), .06) / .05, 0, 1) * .45, .12)[:, None]
    fx, mu = fx * duck ** .6 * .9, mu * duck
    out = vo + fx + mu
    k = min(n, int(.35 * SR))
    out[-k:] *= np.linspace(1, 0, k)[:, None]
    return out, {"voice": vo, "effects": fx, "music": mu}


def write_wav(path, x):
    x = np.atleast_2d(x.T).T
    with wave.open(str(path), "wb") as w:
        w.setnchannels(x.shape[1])
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())
