"""Synthesizes the game's sound effects + music loop into assets/sounds (16-bit mono WAV)."""
import os
import wave

import numpy as np

SR = 22050
OUT = os.path.join(os.path.dirname(__file__), "..", "assets", "sounds")
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)


def t(d):
    return np.arange(int(SR * d)) / SR


def env(n, a=0.005, decay=8.0):
    x = np.arange(n) / SR
    e = np.exp(-x * decay)
    att = int(SR * a)
    if att > 0:
        e[:att] *= np.linspace(0, 1, att)
    return e

def lowpass(x, k):
    k = max(1, int(k))
    return np.convolve(x, np.ones(k) / k, mode="same")


def save(name, x, vol=0.9):
    x = x / (np.max(np.abs(x)) + 1e-9) * vol
    data = (x * 32767).astype(np.int16)
    with wave.open(os.path.join(OUT, name + ".wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(data.tobytes())


def noise(d):
    return rng.uniform(-1, 1, int(SR * d))


def gunshot(d, decay, lp, boom_f, boom_amt):
    n = noise(d)
    x = lowpass(n, lp) * env(len(n), 0.001, decay)
    tt = t(d)
    x += boom_amt * np.sin(2 * np.pi * boom_f * tt * np.exp(-tt * 6)) * env(len(tt), 0.001, decay * 0.7)
    return x


save("shot_pistol", gunshot(0.35, 18, 2, 140, 0.8))
save("shot_auto", gunshot(0.22, 26, 2, 170, 0.6), 0.75)
save("shot_heavy", gunshot(0.7, 9, 3, 90, 1.2))
# explosion: rumbling filtered noise
d = 1.8
x = lowpass(noise(d), 18) * env(int(SR * d), 0.005, 2.6)
x += 0.8 * np.sin(2 * np.pi * 45 * t(d)) * env(int(SR * d), 0.002, 3.5)
save("explosion", x)
# punch: low thump + short noise
d = 0.25
save("punch", np.sin(2 * np.pi * 90 * t(d) * np.exp(-t(d) * 10)) * env(int(SR * d), 0.002, 22) + 0.4 * lowpass(noise(d), 4) * env(int(SR * d), 0.001, 40))
# stab
d = 0.2
save("stab", lowpass(noise(d), 2) * env(int(SR * d), 0.001, 30) + 0.5 * np.sin(2 * np.pi * 200 * t(d)) * env(int(SR * d), 0.001, 30), 0.7)
# swing (whoosh)
d = 0.3
w = lowpass(noise(d), 6) * np.sin(np.pi * np.linspace(0, 1, int(SR * d)))
save("swing", w, 0.45)
# cash: two bright bells
d = 0.5
tt = t(d)
x = np.sin(2 * np.pi * 1318 * tt) * env(len(tt), 0.002, 9)
x2 = np.zeros_like(x)
off = int(SR * 0.08)
x2[off:] = np.sin(2 * np.pi * 1760 * tt[: len(tt) - off]) * env(len(tt) - off, 0.002, 8)
save("cash", x + x2, 0.6)
# pickup: rising arpeggio
parts = []
for f in [523, 659, 784, 1046]:
    tt = t(0.08)
    parts.append(np.sin(2 * np.pi * f * tt) * env(len(tt), 0.002, 12))
save("pickup", np.concatenate(parts), 0.6)
# equip: metallic click
d = 0.15
save("equip", lowpass(noise(d), 1) * env(int(SR * d), 0.0005, 60) + 0.3 * np.sin(2 * np.pi * 2400 * t(d)) * env(int(SR * d), 0.0005, 50), 0.6)
# door
d = 0.35
save("door", np.sin(2 * np.pi * 70 * t(d)) * env(int(SR * d), 0.002, 14) + 0.5 * lowpass(noise(d), 8) * env(int(SR * d), 0.001, 20), 0.7)
# crash
d = 0.8
save("crash", lowpass(noise(d), 3) * env(int(SR * d), 0.001, 5) + 0.6 * np.sin(2 * np.pi * 60 * t(d)) * env(int(SR * d), 0.001, 6))
# footstep
d = 0.12
save("step", lowpass(noise(d), 12) * env(int(SR * d), 0.001, 40), 0.35)
# launch (rocket hiss)
d = 0.8
save("launch", lowpass(noise(d), 3) * env(int(SR * d), 0.01, 3) + 0.5 * np.sin(2 * np.pi * 120 * t(d)) * env(int(SR * d), 0.001, 10), 0.8)
save("throw", lowpass(noise(0.25), 5) * np.sin(np.pi * np.linspace(0, 1, int(SR * 0.25))), 0.4)
# hurt: low grunt
d = 0.25
tt = t(d)
save("hurt", np.sign(np.sin(2 * np.pi * (140 - 60 * tt / d) * tt)) * env(len(tt), 0.005, 12) * 0.5, 0.5)
# engine loop (1s, seamless): harmonics of 40 Hz + rumble
d = 1.0
tt = t(d)
x = sum(np.sin(2 * np.pi * 40 * k * tt) / k for k in range(1, 7))
x += 0.25 * lowpass(noise(d), 30)
save("engine", x, 0.5)
# mission passed jingle
parts = []
for f, dd in [(523, 0.15), (659, 0.15), (784, 0.15), (1046, 0.45)]:
    tt = t(dd)
    parts.append((np.sin(2 * np.pi * f * tt) + 0.4 * np.sin(2 * np.pi * f * 2 * tt)) * env(len(tt), 0.005, 3))
save("passed", np.concatenate(parts), 0.7)
# wasted: falling tone
d = 1.6
tt = t(d)
save("wasted", np.sin(2 * np.pi * (300 * np.exp(-tt * 1.2)) * tt) * env(len(tt), 0.01, 1.5), 0.7)

# ambient music loop (16 bars, 90 bpm): bass + pad chords + soft hats
beat = 60 / 90
bars = 8
d = beat * 4 * bars
tt = t(d)
music = np.zeros_like(tt)
chords = [(220, 261.6, 329.6), (174.6, 220, 261.6), (196, 246.9, 293.7), (164.8, 207.7, 246.9)]
for b in range(bars):
    c = chords[b % 4]
    s0 = int(b * 4 * beat * SR)
    s1 = int((b + 1) * 4 * beat * SR)
    seg = tt[s0:s1] - tt[s0]
    pad = sum(np.sin(2 * np.pi * f * seg) for f in c) * 0.18
    pad *= np.minimum(1, seg * 4) * np.minimum(1, (seg[-1] - seg) * 4 + 0.05)
    music[s0:s1] += pad
    for q in range(4):
        q0 = s0 + int(q * beat * SR)
        n = int(beat * SR * 0.9)
        if q0 + n > len(music):
            n = len(music) - q0
        st = np.arange(n) / SR
        music[q0 : q0 + n] += 0.5 * np.sin(2 * np.pi * (c[0] / 2) * st) * np.exp(-st * 3)
        h0 = q0 + int(beat * SR / 2)
        hn = min(int(SR * 0.05), len(music) - h0)
        if hn > 0:
            music[h0 : h0 + hn] += 0.08 * rng.uniform(-1, 1, hn) * np.exp(-np.arange(hn) / SR * 80)
save("music", music, 0.5)

# police siren loop (2 s wail, seamless)
d = 2.0
tt = t(d)
f = 750 + 350 * np.sin(2 * np.pi * 0.5 * tt)
ph = 2 * np.pi * np.cumsum(f) / SR
save("siren", np.sign(np.sin(ph)) * 0.35 + 0.65 * np.sin(ph), 0.6)
print("ok")
