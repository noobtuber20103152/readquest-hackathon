"""Makes the loops and effects in assets/sounds from scratch, so nothing here needs a licence. Needs numpy.
Run: python3 scripts/make-sounds.py"""
import wave
from pathlib import Path
import numpy as np

RATE = 22050
OUT = Path(__file__).resolve().parent.parent / "assets" / "sounds"
rng = np.random.default_rng(7)
t_of = lambda s: np.arange(int(s * RATE)) / RATE
midi = lambda n: 440 * 2 ** ((n - 69) / 12)


def kick():
    t = t_of(0.32)
    return np.sin(2 * np.pi * (48 * t + 9 * (1 - np.exp(-t * 28)))) * np.exp(-t * 11)
def snare():
    t = t_of(0.2)
    n = np.diff(rng.standard_normal(len(t) + 1))
    return 0.35 * n * np.exp(-t * 24) + 0.5 * np.sin(2 * np.pi * 185 * t) * np.exp(-t * 28)
def hat(open_=False):
    t = t_of(0.18 if open_ else 0.05)
    return 0.16 * np.diff(rng.standard_normal(len(t) + 1)) * np.exp(-t * (18 if open_ else 80))
def bass(note, s):
    t = t_of(s)
    f = midi(note)
    return 0.55 * (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t)) * np.minimum(1, t * 120) * np.exp(-t * 2.2) * np.minimum(1, (s - t) * 60)
def pluck(note, s=0.9, decay=5.0):
    t = t_of(s)
    f = midi(note)
    return sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-t * decay * (1 + 0.5 * k)) for k, a in [(1, 1), (2, 0.45), (3, 0.2), (4, 0.08)]) * np.minimum(1, t * 300)
def pad(notes, s):
    t = t_of(s)
    env = np.minimum(1, t / 0.5) * np.minimum(1, (s - t) / 0.5)
    return sum(np.sin(2 * np.pi * midi(n) * d * t + n) for n in notes for d in (0.997, 1.003)) / (2 * len(notes)) * env
def tabla(high):
    t = t_of(0.28)
    if high:
        return (0.6 * np.sin(2 * np.pi * 390 * t) + 0.3 * np.sin(2 * np.pi * 780 * t)) * np.exp(-t * 17)
    return 0.9 * np.sin(2 * np.pi * (82 * t + 1.6 * (1 - np.exp(-t * 14)))) * np.exp(-t * 9)


class Loop:
    """Sounds that run past the end wrap to the start, so the loop has no seam."""
    def __init__(self, bpm, bars):
        self.beat = 60 / bpm
        self.buf = np.zeros(round(bars * 4 * self.beat * RATE))
    def add(self, beat, sound, gain=1.0):
        at = round(beat * self.beat * RATE)
        idx = (at + np.arange(len(sound))) % len(self.buf)
        np.add.at(self.buf, idx, sound * gain)


def save(name, x, peak):
    x = np.tanh(x / np.max(np.abs(x)) * 1.3)
    x = x / np.max(np.abs(x)) * peak
    with wave.open(str(OUT / f"{name}.wav"), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE)
        w.writeframes((x * 32767).astype("<i2").tobytes())


def rap():  # 90 BPM boom bap, four bars
    l = Loop(90, 4)
    for bar, root in enumerate([45, 45, 41, 43]):
        b = bar * 4
        for x in (0, 1.75, 2.5): l.add(b + x, kick(), 0.95)
        for x in (1, 3): l.add(b + x, snare(), 0.8)
        for i in range(8): l.add(b + i / 2 + (0.06 if i % 2 else 0), hat(i == 7), 0.7 if i % 2 else 1)
        for x, d in ((0, 0.6), (1.75, 0.3), (2.5, 0.6)): l.add(b + x, bass(root - 12, d), 0.8)
        for i, n in enumerate((12, 15, 19)): l.add(b + 0.5 + i * 0.75, pluck(root + n + (1 if root != 45 and i == 1 else 0)), 0.16)
    save("rap-beat", l.buf, 0.8)
def antakshari():  # 100 BPM, tabla and a plucked raag-like phrase
    l = Loop(100, 4)
    phrase = [62, 66, 67, 69, 71, 69, 67, 66, 62, 64, 66, 69, 74, 71, 69, 66]
    for bar in range(4):
        b = bar * 4
        for x, h in ((0, 0), (0.5, 1), (1, 1), (1.5, 0), (2, 0), (2.5, 1), (2.75, 1), (3, 1), (3.5, 0)): l.add(b + x, tabla(h), 0.75 if x % 1 == 0 else 0.5)
        for i in range(4): l.add(b + i, pluck(phrase[bar * 4 + i], 1.1, 3.5), 0.3)
        l.add(b, bass(38, 1.6), 0.5)
        for i in range(8): l.add(b + i / 2, hat(), 0.3)
    save("antakshari-beat", l.buf, 0.8)
def story():  # 72 BPM, slow and uneasy
    l = Loop(72, 4)
    for bar, chord in enumerate([(45, 52, 57, 60), (41, 48, 57, 60), (38, 50, 57, 62), (40, 52, 56, 59)]):
        l.add(bar * 4 - 0.4, pad(chord, 4.8 * 60 / 72), 0.55)
        l.add(bar * 4, bass(chord[0] - 12, 2.2), 0.4)
        for i, n in enumerate((chord[1], chord[2], chord[3], chord[2])): l.add(bar * 4 + i, pluck(n + 12, 1.4, 3), 0.14)
        for x in (0, 0.35): l.add(bar * 4 + x, kick(), 0.3)
    save("story-score", l.buf, 0.7)


def seq(*notes, gap=0.09, s=0.5, decay=6):
    out = np.zeros(int((gap * len(notes) + s) * RATE))
    for i, n in enumerate(notes):
        p = pluck(n, s, decay)
        at = int(i * gap * RATE)
        out[at:at + len(p)] += p
    return out
def drop():
    t = t_of(0.75)
    fall = np.sin(2 * np.pi * (60 * t + 40 * (1 - np.exp(-t * 7)))) * np.exp(-t * 4)
    chime = np.pad(seq(88, 95, gap=0.07, s=0.55), (0, len(t)))[:len(t)]
    return fall + 0.45 * chime
def buzzer():
    t = t_of(0.4)
    return np.sign(np.sin(2 * np.pi * 146 * t)) * 0.5 * np.minimum(1, (0.4 - t) * 30) + np.sign(np.sin(2 * np.pi * 155 * t)) * 0.4 * np.minimum(1, (0.4 - t) * 30)


OUT.mkdir(parents=True, exist_ok=True)
rap(); antakshari(); story()
save("drop", drop(), 0.8)
save("right", seq(76, 81, 88), 0.7)
save("wrong", seq(57, 52, gap=0.14, s=0.4, decay=7), 0.7)
save("buzz", buzzer(), 0.6)


def fanfare(*steps, s=1.1):
    """Chords one after another: (start in seconds, notes)."""
    end = max(at for at, _ in steps) + s
    out = np.zeros(int(end * RATE) + RATE // 10)
    for at, notes in steps:
        for n in notes:
            p = pluck(n, s, 3.2)
            i = int(at * RATE)
            out[i:i + len(p)] += p / len(notes) ** 0.5
    return out
save("win", fanfare((0, (72, 76)), (0.12, (76, 79)), (0.24, (79, 84)), s=0.8), 0.6)
save("open", fanfare((0, (60, 67)), (0.16, (64, 72)), (0.32, (67, 76)), (0.5, (72, 79, 84))), 0.65)
save("level", fanfare((0, (67,)), (0.1, (72,)), (0.2, (76,)), (0.3, (79,)), (0.46, (72, 76, 79, 84))), 0.65)
save("perfect", fanfare((0, (72, 79)), (0.14, (74, 81)), (0.28, (76, 83)), (0.42, (79, 86)), (0.62, (76, 79, 84, 91)), s=1.4), 0.65)
