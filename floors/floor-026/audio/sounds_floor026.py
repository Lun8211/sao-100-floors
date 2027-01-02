#!/usr/bin/env python3
"""Makes the ambient sounds of Floor 26. Like the music, everything is computed; no recordings are used.

    python sounds_floor026.py               every sound
    python sounds_floor026.py birds sheep   only these

Writes one WAV per sound into ./out/sounds. Loops are seamless. Anything with a place in the world is mono, so a game can
position it; the two beds that surround the listener (wind, leaves) and the guitar notes are stereo.
Needs numpy and compose_floor026.py beside it. Sounds: CC BY-SA 4.0. This script: MIT.
"""
import sys
from pathlib import Path

import numpy as np

from compose_floor026 import GUITAR, SR, TAU, in_box, midi, pluck, power_of_two, room, wander

HERE = Path(__file__).resolve().parent
LOOP = 64 * SR


# ================================================================ tools
def spectrum(n):
    return np.fft.rfftfreq(n, 1 / SR)


def noise(n, rng, gain):
    """Noise with the given strength at each pitch, at unit loudness. It has no beginning or end, so it loops."""
    f = spectrum(n)
    x = np.fft.irfft(gain(f) * np.exp(1j * rng.uniform(0, TAU, len(f))), n)
    return x / x.std()


def band(lo, hi, slope=6):
    return lambda f: (f / lo) ** slope / (1 + (f / lo) ** slope) / (1 + (f / hi) ** slope)


def tide(n, rng, turns):
    """A slow wandering made of whole turns, so it meets itself at the end. turns: (how many in the loop, strength)"""
    x = np.arange(n) / n
    y = sum(a * np.sin(TAU * k * x + rng.uniform(0, TAU)) for k, a in turns)
    return y / y.std()


def crackle(n, rng, per_second, width):
    """Uneven, crumbling strength: most of the time quiet, with quick peaks. Makes hiss sound like many small things."""
    m = n // 48
    w = wander(m + width, width, rng)[:m]
    w[-width:] = w[-width:] * np.linspace(1, 0, width) + w[0] * np.linspace(0, 1, width)
    return np.interp(np.arange(n) / 48, np.arange(m), np.exp(per_second * w))


def put(y, at, sound, gain=1.0, loop=True):
    i = int(at * SR)
    if loop:
        np.add.at(y, (np.arange(len(sound)) + i) % len(y), gain * sound)
    elif i < len(y):
        if i < 0:
            sound, i = sound[-i:], 0
        s = sound[:len(y) - i]
        y[i:i + len(s)] += gain * s


def ring(pitches, strengths, t60, seconds, rng, loose=0.004):
    """A struck object: each partial fades at its own rate"""
    x = np.arange(int(seconds * SR)) / SR
    return sum(a * np.exp(-6.91 * x / d) * np.sin(TAU * p * (1 + rng.normal(0, loose)) * x + rng.uniform(0, .6)) for p, a, d in zip(pitches, strengths, t60))


def puff(seconds, rng, lo, hi, fall):
    """A short burst of noise between two pitches"""
    n = int(seconds * SR)
    return noise(n, rng, band(lo, hi, 4)) * np.exp(-np.arange(n) / SR / fall)


def edges(x, start=.002, stop=.02):
    a, b = max(2, int(start * SR)), max(2, int(stop * SR))
    x = x.copy()
    x[:a] *= np.sin(.5 * np.pi * np.arange(a) / a) ** 2
    x[-b:] *= np.cos(.5 * np.pi * np.arange(b) / b) ** 2
    return x


def distance(x, dull, scatter, rng, loop=True, tail=.28, low=30):
    """Air and grass take the top off a far sound and smear it a little. dull: where the treble starts to go, in Hz. low: nothing below this"""
    n = len(x) if loop else len(x) + int(tail * SR)
    size = n if loop else power_of_two(n)
    f, t = spectrum(size), np.arange(int(tail * SR)) / SR
    smear = rng.normal(0, 1, len(t)) * np.exp(-6.91 * t / tail) * np.clip(t / .008, 0, 1)
    smear /= np.sqrt((smear ** 2).sum())
    h = (1 + scatter * np.fft.rfft(smear, size) / (1 + (f / 3500) ** 2)) / (1 + (f / dull) ** 2) * (f / low) ** 4 / (1 + (f / low) ** 4)
    return np.fft.irfft(np.fft.rfft(x, size) * h, size)[:n]


def level(x, peak_db):
    return x * 10 ** (peak_db / 20) / np.abs(x).max()


# ================================================================ the hills
GUST = [(3, .5), (5, .9), (7, .9), (9, .6), (13, .4), (19, .25)]  # in a 64 s loop: long breaths of 5 to 20 s


def air(rng, late=0.0):
    """The same gusts for everything that moves in the wind. late: seconds behind"""
    g = tide(LOOP, np.random.default_rng(260), GUST)
    return np.roll(g, int(late * SR)) + .18 * tide(LOOP, rng, [(37, 1), (53, 1), (71, .8), (97, .6)])


def hill_wind():
    """A light, cool breeze over open grass. It comes from the north-west, so it reaches one ear a moment before the other."""
    rng, out = np.random.default_rng(1), []
    same = {i: noise(LOOP, rng, band(lo, hi)) for i, (lo, hi) in enumerate([(110, 240), (220, 480)])}
    for late in (0.0, .45):
        g, y = air(rng, late), np.zeros(LOOP)
        for i, (lo, hi, db, moved) in enumerate([(110, 240, -1, .30), (220, 480, -2, .38), (440, 950, -7, .50), (900, 1900, -15, .68), (1800, 3800, -23, .85)]):
            own = noise(LOOP, rng, band(lo, hi))
            own = .75 * own + .66 * same[i] if i in same else own
            y += 10 ** (db / 20) * own * np.exp(moved * g)
        blades = noise(LOOP, rng, band(2600, 6500, 4)) * crackle(LOOP, rng, .7, 9)
        out.append(y + .055 * blades * np.exp(.95 * g))
    return np.stack(out, 1)


def tree_leaves():
    """The whole crown of the Great Tree: every leaf moves together, slowly, and then goes still."""
    rng, out = np.random.default_rng(2), []
    for late in (1.0, 1.9):
        push = np.exp(1.15 * air(rng, late))
        sway = push / (1 + .30 * push)
        y = np.zeros(LOOP)
        for lo, hi, db, rough in [(700, 1500, -13, .35), (1400, 3000, -4, .48), (2800, 5600, 0, .58), (5200, 10500, -6, .62)]:
            y += 10 ** (db / 20) * noise(LOOP, rng, band(lo, hi, 4)) * crackle(LOOP, rng, rough, 11) * sway ** (1.15 if lo > 2000 else .9)
        ticks = np.zeros(LOOP)
        at = rng.uniform(0, LOOP / SR, 2600)
        for t in at[rng.uniform(0, 1, len(at)) < sway[(at * SR).astype(int)] / sway.max() * .9]:  # single leaves, close by
            n = int(rng.uniform(.004, .012) * SR)
            x = np.arange(n) / SR
            put(ticks, t, np.sin(TAU * rng.uniform(2200, 6500) * x) * np.exp(-x / .0018) * rng.lognormal(0, .4))
        ticks = distance(ticks, 9000, .3, rng, low=1500)
        out.append(y + .9 * ticks)
    return np.stack(out, 1)


def chirp(f0, f1, seconds, rng, bow=0.0, buzz=0.0):
    """One syllable of birdsong: nearly a pure tone sliding from f0 to f1. bow: how far it arches on the way"""
    n = int(seconds * SR)
    x = np.arange(n) / n
    f = f0 * (f1 / f0) ** x * (1 + bow * np.sin(np.pi * x)) * (1 + .004 * wander(n, 401, rng))
    p = np.cumsum(f) / SR * TAU
    shape = np.sin(np.pi * x ** .72) ** 1.3
    if buzz:
        shape = shape * (1 - buzz * (.5 + .5 * np.sin(TAU * rng.uniform(85, 120) * x * seconds)))
    return shape * (np.sin(p) + .07 * np.sin(2 * p + 1) + .02 * np.sin(3 * p))


def cheeps(rng):
    """A small bird feeding around the flock: one to three thin falling notes"""
    top, y = rng.uniform(6000, 7200), np.zeros(int(.7 * SR))
    for i in range(rng.integers(1, 4)):
        put(y, i * rng.uniform(.13, .19), chirp(top * rng.uniform(.98, 1.02), top * rng.uniform(.70, .78), rng.uniform(.040, .062), rng, .04), rng.uniform(.6, 1), False)
    return y


def twitter(rng):
    """A finch: a quick, uneven run of little notes"""
    y, t, base = np.zeros(int(1.6 * SR)), 0.0, rng.uniform(4000, 4700)
    for i in range(rng.integers(6, 11)):
        d = rng.uniform(.036, .070)
        a, b = base * rng.uniform(.85, 1.35), base * rng.uniform(.85, 1.35)
        put(y, t, chirp(a, b, d, rng, rng.uniform(-.08, .10), rng.choice([0, 0, .5])), rng.uniform(.5, 1) * min(1, .5 + i * .2), False)
        t += d + rng.uniform(.028, .060)
    return y


def two_notes(rng):
    """A tit in the branches: high, low, high, low"""
    y, t, hi = np.zeros(int(2.4 * SR)), 0.0, rng.uniform(4500, 5100)
    lo = hi * rng.uniform(.76, .82)
    for i in range(rng.integers(3, 6)):
        for f, d in ((hi, .085), (lo, .125)):
            put(y, t, chirp(f * 1.02, f * .985, d * rng.uniform(.94, 1.06), rng, .008), .75 + .25 * (f == hi), False)
            t += d + rng.uniform(.030, .042)
        t += rng.uniform(.03, .05)
    return y


def lark(rng, seconds):
    """A lark high over the grass: one unbroken stream, each idea said a few times before the next"""
    y, t = np.zeros(int((seconds + .3) * SR)), 0.0
    while t < seconds:
        a, b, d = rng.uniform(2900, 5600), rng.uniform(2900, 5600), rng.uniform(.042, .115)
        bow, buzz, gap = rng.uniform(-.12, .14), rng.choice([0, 0, 0, .6]), rng.uniform(.014, .034)
        for _ in range(rng.integers(2, 6)):
            swell = np.sin(np.pi * np.clip(t / seconds, .02, .98)) ** .4
            put(y, t, chirp(a * rng.uniform(.985, 1.015), b * rng.uniform(.985, 1.015), d * rng.uniform(.94, 1.06), rng, bow, buzz), swell * rng.uniform(.65, 1), False)
            t += d + gap
    return y


def birds():
    """Small birds: feeding calls near the flock, a finch, a tit in the tree and a lark far above. They leave each other room."""
    rng, y = np.random.default_rng(3), np.zeros(LOOP)
    near, far = np.zeros(LOOP), np.zeros(LOOP)
    t = 1.0
    while t < 62:
        put(near, t, cheeps(rng), rng.uniform(.25, .6))
        t += rng.uniform(1.6, 5.2)
    for t in (4.5, 19.0, 33.5, 51.0):
        put(near, t + rng.uniform(-1, 1), twitter(rng), rng.uniform(.35, .6))
    for t in (11.0, 26.5, 44.0, 57.5):
        put(near, t + rng.uniform(-1, 1), two_notes(rng), rng.uniform(.45, .7))
    for t, d in ((13.0, 9.5), (37.0, 11.0)):
        put(far, t, lark(rng, d), .34)
    return distance(near, 9000, .22, rng) + distance(far, 5200, .5, rng)


def birds_fly_up():
    """The first warning: a dozen small birds leave the grass at once"""
    rng, y = np.random.default_rng(4), np.zeros(int(2.2 * SR))
    for i in range(13):
        d, beat = rng.uniform(.45, .9), rng.uniform(17, 24)
        n = int(d * SR)
        x = np.arange(n) / SR
        wings = noise(n, rng, band(700, 4200, 4)) * np.clip(np.sin(TAU * beat * x), 0, 1) ** 2.2 * np.exp(-x / (d * .45))
        put(y, rng.exponential(.14), edges(wings, .006, .08), rng.uniform(.4, 1), False)
        if i % 3 == 0:
            put(y, rng.uniform(.05, .5), cheeps(rng), .45, False)
    return distance(y, 7000, .25, rng, False)


def bleat(f0, seconds, small, rng):
    """One sheep. small: 1 for a ewe, more for a lamb. A buzzing throat behind a mouth that opens from 'm' to 'eh', with the shake sheep have"""
    n = int(seconds * SR)
    x, t = np.arange(n) / n, np.arange(n) / SR
    settle, rate = np.clip((t - .10) / .16, 0, 1), rng.uniform(8.2, 10.4)
    shake = np.sin(TAU * np.cumsum(rate * (1 + .10 * x + .05 * wander(n, 4801, rng))) / SR)
    f = f0 * (1 + .11 * np.sin(np.pi * np.clip(x * 1.25, 0, 1)) - .13 * x ** 2) * (1 + .042 * settle * shake + .008 * wander(n, 601, rng))
    phase, opened = np.cumsum(f) / SR * TAU, np.clip(t / .15, 0, 1) ** 1.5
    mouth = [(330, 700, 190, 1.0), (1000, 1380, 240, .80), (1900, 2180, 330, .46), (2800, 2980, 420, .27), (3600, 3780, 560, .14)]
    def through(g):
        return sum(a * (.35 + .65 * opened if i else 1) / (1 + ((g - small * (m + (e - m) * opened)) / (small * w * .5)) ** 2) ** .72 for i, (m, e, w, a) in enumerate(mouth))
    y = sum(k ** -.40 * k * f0 / (k * f0 + 420) * through(k * f) * np.sin(k * phase + .3 * k) for k in range(1, int(5200 * small ** .5 / f0)))
    breath = noise(n, rng, band(500, 3600, 3)) * through(np.full(n, 1300.0 * small)) * .30
    loud = np.clip(t / .07, 0, 1) ** 1.2 * np.clip((seconds - t) / .16, 0, 1) ** 1.3 * (1 - .20 * x)
    return (y + breath) * loud * (1 - .56 * settle * (.5 + .5 * shake) ** 1.4)


def sheep():
    """Sheep down the slope, calling and answering one another"""
    rng, y = np.random.default_rng(5), np.zeros(LOOP)
    ewes = [(148, 1.0), (171, 1.04), (193, 1.08), (212, 1.12)]
    for t in (2.5, 10.8, 19.6, 27.0, 36.9, 45.5, 54.8):
        a, b = rng.choice(4, 2, replace=False)
        put(y, t, bleat(ewes[a][0] * rng.uniform(.97, 1.03), rng.uniform(.75, 1.15), ewes[a][1], rng), rng.uniform(.55, .9))
        after = t + rng.uniform(1.5, 2.4)
        if rng.uniform() < .45:
            put(y, after, bleat(rng.uniform(296, 338), rng.uniform(.45, .62), 1.34, rng), rng.uniform(.35, .5))  # a lamb
        else:
            put(y, after, bleat(ewes[b][0] * rng.uniform(.97, 1.03), rng.uniform(.6, .95), ewes[b][1], rng), rng.uniform(.3, .5))
    return distance(y, 3000, .45, rng, low=110)


def lamb(seed, cries, small=1.40):
    """The lamb that goes missing, close enough to touch. cries: (when, pitch, how long, how loud). small: 1.04 is its mother"""
    def make():
        rng = np.random.default_rng(seed)
        y = np.zeros(int((cries[-1][0] + cries[-1][2] + .25) * SR))
        for at, f0, seconds, loud in cries:
            put(y, at, bleat(f0, seconds, small, rng), loud, False)
        return edges(distance(y, 8500, .15, rng, False, low=170 if small > 1.2 else 110), .004, .15)
    return make


# The goats' bells are tuned to notes of the floor's music, so a flock never clashes with it
BELLS = [midi(p) for p in ('D5', 'G5', 'A5', 'B5', 'D6', 'E6')]


def bell(m, strike, rng):
    """A small hammered iron bell: a short, warm clonk, never quite the same twice"""
    f = 440 * 2 ** ((m - 69) / 12)
    parts = np.array([1, 1.483, 1.951, 2.547, 3.18, 3.94, 5.07])
    loud = np.array([1, .50, .36, .40, .24, .17, .10]) * rng.lognormal(0, .28, 7) * np.linspace(1, .5 + .8 * strike, 7)
    fade = np.array([.95, .62, .52, .40, .29, .21, .15]) * (740 / f) ** .35
    y = ring(f * parts, loud, fade, 1.3, rng, .0002) + .5 * ring(f * parts * 1.0021, loud, fade * .9, 1.3, rng, .0002)
    y[:480] += .35 * strike * puff(.010, rng, 2500, 9000, .0016)
    return edges(y, .0008, .10) * strike


def grazing_bells():
    """Six goats grazing: their bells knock when a head comes up or a goat takes a step"""
    rng, y = np.random.default_rng(6), np.zeros(LOOP)
    for i, m in enumerate(BELLS):
        t, own = rng.uniform(0, 4), rng.uniform(.45, 1)
        while t < 63:
            for _ in range(rng.integers(1, 5)):
                put(y, t, bell(m, rng.uniform(.3, 1), rng), own)
                t += rng.uniform(.17, .46)
            t += rng.uniform(1.4, 5.6)
    return distance(y, 6500, .30, rng, low=380)


def walking_bells():
    """The flock on the move: the same bells, in step with the goats"""
    rng, y = np.random.default_rng(7), np.zeros(32 * SR)
    for m in BELLS:
        pace, own, n = rng.uniform(.52, .64), rng.uniform(.45, 1), 0
        beats = int(round(32 / pace))
        for i in range(beats):
            if rng.uniform() < .82:
                put(y, (i * 32 / beats + rng.normal(0, .035)) % 32, bell(m, rng.uniform(.35, .9), rng), own)
            if rng.uniform() < .25:
                put(y, (i * 32 / beats + .15 + rng.normal(0, .02)) % 32, bell(m, rng.uniform(.2, .45), rng), own)
    return distance(y, 6500, .30, rng, low=380)


def few_bells():
    """Half the goats are gone. Three bells, and long silences between them."""
    rng, y = np.random.default_rng(12), np.zeros(LOOP)
    for m, t in ((BELLS[1], 3.5), (BELLS[3], 13.0), (BELLS[4], 24.0)):
        own = rng.uniform(.6, .95)
        while t < 61:
            for _ in range(rng.integers(1, 4)):
                put(y, t, bell(m, rng.uniform(.3, .9), rng), own)
                t += rng.uniform(.20, .52)
            t += rng.uniform(13, 21)
    return distance(y, 6500, .30, rng, low=380)


def chop(rng, split):
    """An axe going into a log, and sometimes the two halves falling"""
    y = np.zeros(int(1.1 * SR))
    put(y, 0, edges(ring([168, 305, 472, 748, 1130, 1690], [1, .85, .7, .5, .36, .2], [.11, .085, .07, .05, .04, .03], .25, rng, .03), .0006, .05), 1, False)
    put(y, 0, puff(.03, rng, 900, 4500, .0035), .5, False)
    if split:
        for t in (rng.uniform(.22, .3), rng.uniform(.33, .5)):
            put(y, t, edges(ring([390, 655, 980, 1420], [1, .7, .5, .3], [.06, .05, .04, .03], .15, rng, .06), .0006, .04), rng.uniform(.18, .32), False)
    return y


def chopping():
    """Someone in Bellwether splitting wood, a kilometre away"""
    rng, y, t = np.random.default_rng(8), np.zeros(48 * SR), 1.0
    while t < 46:
        for i in range(k := rng.integers(2, 5)):
            put(y, t, chop(rng, i == k - 1), rng.uniform(.7, 1))
            t += rng.uniform(1.5, 2.1)
        t += rng.uniform(2.2, 4.5)  # reaching for the next log
    return distance(y, 1500, .6, rng)


def mallet(rng, depth):
    """A wooden mallet on a stake. The deeper the stake goes, the higher the knock."""
    y, p = np.zeros(int(.6 * SR)), 1 + .045 * depth
    put(y, 0, edges(ring(np.array([258, 427, 684, 1075, 1610]) * p, [1, .9, .65, .4, .25], [.11, .095, .07, .05, .035], .3, rng, .012), .0006, .06), 1, False)
    put(y, 0, edges(ring([84, 131], [.3, .2], [.10, .08], .25, rng, .02), .001, .06), 1, False)
    put(y, 0, puff(.02, rng, 500, 3200, .003), .4, False)
    return y


def fence_mending():
    """Everyone gave a little: someone is mending the fence on the east slope, one stake after another"""
    rng, y, t = np.random.default_rng(13), np.zeros(48 * SR), 1.2
    while t < 44:
        for i in range(rng.integers(4, 7)):
            put(y, t, mallet(rng, i), rng.uniform(.7, 1))
            t += rng.uniform(.80, .96)
        t += rng.uniform(3.0, 5.5)  # on to the next stake
    return distance(y, 3200, .45, rng)


def shutter(seed):
    """Evening in Bellwether: a wooden shutter swings to, and the latch drops"""
    def make():
        rng, y = np.random.default_rng(seed), np.zeros(int(1.4 * SR))
        put(y, 0, level(creak(seed + 1, .22, 30, 70)(), 0), .10, False)
        t = .30
        for gain in (1, rng.uniform(.22, .34)):  # it claps shut and bounces once
            put(y, t, edges(ring([205, 342, 498, 760, 1120], [1, .8, .6, .4, .22], [.13, .11, .08, .06, .04], .35, rng, .03), .0008, .08), gain, False)
            put(y, t, puff(.05, rng, 250, 2600, .007), .55 * gain, False)
            t += rng.uniform(.075, .10)
        put(y, t + rng.uniform(.14, .24), edges(ring([1420, 2310, 3340, 4800], [1, .7, .5, .3], [.055, .042, .03, .02], .12, rng, .02), .0004, .03), .20, False)
        return edges(distance(y, 7000, .25, rng, False), .001, .2)
    return make


def guitar_note(name, seed):
    """One soft note, heard after sitting under the tree for a while. Never a tune."""
    def make():
        rng = np.random.default_rng(seed)
        y = np.concatenate([pluck(midi(name), 5.5, .30, rng), np.zeros(int(2.5 * SR))])
        x, ir = in_box(y, GUITAR), room(2.2)
        size = power_of_two(len(x) + len(ir))
        wet = np.fft.irfft(np.fft.rfft(x, size, axis=0) * np.fft.rfft(ir, size, axis=0), size, axis=0)[:len(x)]
        x = x + .34 * wet
        return x * np.clip((len(x) - np.arange(len(x))) / (1.5 * SR), 0, 1)[:, None]
    return make


# ================================================================ a dog and a lantern
def glide(x, points):
    """A smooth line through a few (when, how much) points"""
    y = np.interp(x, *zip(*points))
    w = np.hanning(max(3, len(x) // 7))
    pad = len(w) // 2
    return np.convolve(np.pad(y, pad, 'edge'), w / w.sum(), 'same')[pad:pad + len(x)]


def whine(peak, seconds, rng):
    """One whimper of a dog with its mouth shut: it leaps up, trembles, and sinks into breath"""
    n = int(seconds * SR)
    x, t = np.arange(n) / n, np.arange(n) / SR
    shiver = np.sin(TAU * np.cumsum(rng.uniform(9.0, 11.5) * (1 + .12 * wander(n, 4801, rng))) / SR) * np.clip((t - .12) / .2, 0, 1)
    f = peak * glide(x, [(0, .66), (.08, .92), (.22, 1), (.50, .95), (.80, .77), (1, .62)])
    f = f * (1 + .035 * np.clip(seconds - .5, 0, .5) * np.sin(TAU * 2.3 * t + 1) + .013 * shiver + .007 * wander(n, 3601, rng) + .003 * wander(n, 301, rng))
    loud = np.clip(glide(x, [(0, 0), (.10, .85), (.28, 1), (.62, .68), (.88, .25), (1, 0)]), 0, 1) * np.clip(t / .02, 0, 1) * np.clip((seconds - t) / .05, 0, 1)
    def nose(g):
        return sum(a / (1 + ((g - m) / w) ** 2) for m, w, a in ((620, 300, 1), (1560, 330, .62), (2560, 430, .40), (3500, 500, .16)))
    phase = np.cumsum(f) / SR * TAU
    y = sum(k ** -.7 * nose(k * f) * loud ** (.85 + .22 * k) * np.sin(k * phase + .4 * k) for k in range(1, 8))
    air = noise(n, rng, band(1100, 5200, 3)) * (.022 * loud + .030 * np.exp(-t / .035) + .030 * np.clip((x - .72) / .2, 0, 1) * np.clip((1 - x) / .10, 0, 1))
    return y * (1 - .24 * (.5 + .5 * shiver) * np.clip(x * 1.6, 0, 1)) + air * np.clip(t / .006, 0, 1)


def sniff(rng):
    """Nose to the grass"""
    n = int(rng.uniform(.085, .115) * SR)
    x = np.arange(n) / n
    return .13 * noise(n, rng, band(1300, 5600, 3)) * np.sin(.5 * np.pi * np.clip(x / .55, 0, 1)) ** 1.6 * np.clip((1 - x) / .16, 0, 1)


def burr(seed, sniffs, cries):
    """Burr has stopped, and won't go on: the ground ahead is hollow. sniffs: when. cries: (when, how high, how long, how loud)"""
    def make():
        rng = np.random.default_rng(seed)
        y = np.zeros(int((cries[-1][0] + cries[-1][2] + .25) * SR))
        for at in sniffs:
            put(y, at, sniff(rng), rng.uniform(.8, 1), False)
        for at, peak, seconds, loud in cries:
            put(y, at, whine(peak, seconds, rng), loud, False)
        return edges(distance(y, 7500, .16, rng, False, low=250), .004, .15)
    return make


def clink(seed):
    """The wire handle of Wren's lantern drops against the tin as it swings, and rattles to rest"""
    def make():
        rng, y = np.random.default_rng(seed), np.zeros(int(.7 * SR))
        tin, t, hit, gap = np.array([1315, 2070, 2890, 4130, 5620, 7480]) * rng.uniform(.98, 1.02), 0.0, 1.0, rng.uniform(.085, .115)
        for _ in range(rng.integers(3, 5)):
            strength = np.array([.45, 1, .85, .6, .4, .22]) * rng.lognormal(0, .28, 6)
            put(y, t, edges(ring(tin, strength, [.17, .16, .13, .09, .065, .045], .3, rng, .004), .0003, .06), hit, False)
            put(y, t, edges(ring([560, 830], [.5, .35], [.05, .04], .09, rng, .03), .0004, .03), hit, False)  # the empty tin under it
            put(y, t, puff(.006, rng, 3500, 12000, .0009), .45 * hit, False)
            t, gap, hit = t + gap, gap * rng.uniform(.58, .72), hit * rng.uniform(.34, .52)
        return edges(distance(y, 9500, .12, rng, False, low=420), .0003, .15)
    return make


# ================================================================ the ground gives way
def hoof(rng):
    x = np.arange(int(.12 * SR)) / SR
    thud = np.sin(TAU * np.cumsum(70 + 75 * np.exp(-x / .014)) / SR) * np.exp(-x / .024)
    return edges(thud + .45 * puff(.12, rng, 120, 950, .014) + .10 * puff(.12, rng, 1800, 5200, .022), .0015, .03)


def flock_running():
    """The third warning: forty sheep and six goats start to run, all at once"""
    rng, y = np.random.default_rng(9), np.zeros(int(7.5 * SR))
    kit = [hoof(rng) for _ in range(28)]
    for _ in range(46):
        t, stride, own = rng.beta(1.6, 3) * 1.5, rng.uniform(.40, .50), rng.uniform(.30, 1) ** 3.4  # a few run close by, the rest are a rumble
        while t < 7.2:
            for k in (0, .13, .30, .44):  # the four beats of a gallop
                put(y, t + k * stride + rng.normal(0, .008), kit[rng.integers(28)], own * rng.uniform(.6, 1), False)
            t += stride * rng.uniform(.96, 1.04)
    x = np.arange(len(y)) / SR
    return distance(y * np.clip(x / .5, .25, 1) * np.clip((7.5 - x) / 2.8, 0, 1) ** 1.4, 6000, .25, rng, False)


def roots_tearing():
    """The last warning: three seconds of roots letting go under the turf, faster and faster"""
    rng, n = np.random.default_rng(10), int(3.0 * SR)
    y, x = np.zeros(n), np.arange(n) / n
    t = .05
    while t < 2.95:
        p, d = rng.uniform(520, 3800), rng.uniform(.003, .013)
        s = np.arange(int(d * 7 * SR)) / SR
        snap = (np.sin(TAU * p * s) + .6 * np.sin(TAU * p * 1.73 * s + 1)) * np.exp(-s / d)
        put(y, t, edges(snap, .0004, .002), rng.lognormal(-1.1, .75) * (.45 + .75 * t / 3), False)
        t += rng.exponential(1 / (7 + 85 * (t / 3) ** 2.2))
    fibres = noise(n, rng, band(380, 2100, 3)) * np.clip(np.sin(TAU * np.cumsum(22 + 30 * x + 9 * wander(n, 4801, rng)) / SR), 0, 1) ** 5
    earth = noise(n, rng, band(42, 130, 5))
    return edges(y + .62 * fibres * x ** 1.1 + .24 * earth * x ** 1.8, .02, .05)


STEEL = ([61, 96, 143, 201, 266, 354, 447, 596, 771, 1012, 1330], [1, .8, .75, .6, .55, .45, .4, .3, .22, .16, .1],
         [4.6, 4.2, 3.8, 3.5, 3.1, 2.7, 2.3, 1.9, 1.5, 1.1, .8])


def ground_falls():
    """The turf drops, and a second later the earth lands on the riveted steel far below"""
    rng, y = np.random.default_rng(11), np.zeros(int(8 * SR))
    x = np.arange(int(1.6 * SR)) / SR
    put(y, 0, edges(np.sin(TAU * np.cumsum(38 + 40 * np.exp(-x / .06)) / SR) * np.exp(-x / .30), .004, .1), 1.0, False)
    put(y, 0, edges(puff(2.6, rng, 70, 1100, .55), .02, .3), .30, False)
    for i in range(34):  # clods, big ones first
        t, big = 1.02 + rng.exponential(.28), rng.uniform(.15, 1) ** 2
        put(y, t, edges(puff(.25, rng, 60, 700, .030), .001, .05), .55 * big, False)
        if i < 9:
            put(y, t, edges(ring(*STEEL, 6.0, rng, .003), .002, .5), .16 * big, False)
    for _ in range(150):  # stones and crumbs
        t, p = 1.1 + rng.exponential(.62), rng.uniform(1100, 4200)
        put(y, t, edges(ring([p, p * 1.52, p * 2.3], [1, .5, .3], [.10, .07, .04], .12, rng), .0004, .02), .045 * rng.lognormal(0, .6), False)
    return edges(y, .002, 1.5)


# ================================================================ the Hollow Tower
def tap(kind, seed):
    """The foot of the crook, or a thrown stone. Solid is short and dull. Hollow rings for about 0.8 s and shakes the dust up."""
    def make():
        rng, y = np.random.default_rng(seed), np.zeros(int(2.0 * SR))
        if kind == 'board-solid':
            put(y, 0, edges(ring([112, 187, 281, 402], [1, .7, .4, .25], [.11, .085, .06, .045], .3, rng, .02), .0008, .1), 1, False)
            put(y, 0, puff(.02, rng, 300, 2200, .003), .35, False)
        if kind == 'board-hollow':
            put(y, 0, edges(ring([97, 214, 333, 478, 655, 902], [.55, 1, .7, .45, .3, .18], [.45, .82, .66, .48, .34, .24], 1.4, rng, .012), .0008, .3), 1, False)
            put(y, 0, puff(.02, rng, 500, 3500, .003), .30, False)
            for _ in range(46):
                put(y, .03 + rng.exponential(.11), puff(.006, rng, 3000, 9000, .0012), .05 * rng.lognormal(0, .5), False)
        if kind == 'turf-solid':
            put(y, 0, edges(ring([74, 118, 176], [1, .6, .3], [.085, .06, .045], .25, rng, .03), .0015, .08), 1, False)
            put(y, 0, puff(.06, rng, 900, 4200, .009), .14, False)
        if kind == 'turf-hollow':
            put(y, 0, edges(ring([68, 129, 203, 291], [1, .75, .45, .25], [.80, .62, .45, .30], 1.3, rng, .012), .0015, .3), 1, False)
            put(y, 0, puff(.06, rng, 900, 4200, .009), .14, False)
            for _ in range(9):  # crumbs reach the steel a second later
                p = rng.uniform(1500, 3600)
                put(y, 1.02 + rng.exponential(.12), edges(ring([p, p * 1.6], [1, .4], [.14, .08], .16, rng), .0004, .03), .030 * rng.lognormal(0, .4), False)
        return edges(y, .0005, .2)
    return make


def creak(seed, seconds, low, high):
    """Old wood under load: it sticks and slips, dozens of times a second, and the beam sings with each slip"""
    def make():
        rng, n = np.random.default_rng(seed), int((seconds + .5) * SR)
        y, t = np.zeros(n), .02
        while t < seconds:
            u = t / seconds
            rate = low + (high - low) * np.sin(np.pi * u) ** 1.4
            i = int(t * SR)
            y[i:i + 3] += np.array([1, -.6, -.4]) * rng.lognormal(0, .35) * np.sin(np.pi * u) ** .6
            t += rng.normal(1, .13) / rate
        x = np.arange(int(.12 * SR)) / SR
        modes = np.array([265, 418, 602, 861, 1190, 1660, 2280]) * rng.uniform(.86, 1.16)
        wood = sum(a * np.exp(-x * m / 7.5) * np.sin(TAU * m * x) for m, a in zip(modes, [.7, 1, .9, .7, .5, .32, .18]))
        size = power_of_two(n + len(x))
        return edges(np.fft.irfft(np.fft.rfft(y, size) * np.fft.rfft(wood, size), size)[:n], .004, .2)
    return make


def steel_groan(seed, scale):
    """A steel beam cooling: one deep, slow knock that bends a little as it settles"""
    def make():
        rng = np.random.default_rng(seed)
        x = np.arange(int(5.5 * SR)) / SR
        bend = np.cumsum(1 + .028 * np.exp(-x / .35)) / SR
        y = sum(a * np.clip(x / r, 0, 1) * np.exp(-6.91 * x / d) * np.sin(TAU * p * scale * bend + rng.uniform(0, 3))
                for p, a, d, r in [(57, 1, 4.6, .03), (86, .8, 4.0, .05), (131, .55, 3.4, .06), (172, .4, 2.8, .04), (229, .28, 2.2, .03), (311, .16, 1.6, .02), (407, .1, 1.1, .01)])
        y[:int(.3 * SR)] += .5 * edges(puff(.3, rng, 60, 420, .04), .003, .1)
        return edges(y, .002, .8)
    return make


def root_beetle(seed):
    """A beetle as big as a dog, clicking inside a dead root. The more of them you hear, the less you should trust the ground."""
    def make():
        rng, y, t = np.random.default_rng(seed), np.zeros(int(2.4 * SR)), 0.0
        shell, root, gap, count = rng.uniform(.93, 1.07), rng.uniform(.92, 1.08), rng.uniform(.108, .132), rng.integers(9, 14)
        for i in range(count):
            for late, soft in ((0, 1), (rng.uniform(.024, .034), .45)):  # each click is a snap and its echo off the other wing case
                own = soft * rng.uniform(.7, 1) * min(1, .55 + .15 * i)
                put(y, t + late, edges(ring(np.array([1240, 2080, 3150, 4700]) * shell, [1, .8, .5, .3], [.022, .017, .012, .008], .06, rng, .02), .0003, .02), own, False)
                put(y, t + late, edges(ring(np.array([310, 505, 790]) * root, [1, .7, .4], [.075, .058, .042], .16, rng, .02), .0006, .05), .50 * own, False)
            t += gap * rng.uniform(.90, 1.10) * (1 - .015 * i)
        return edges(distance(y[:int((t + .35) * SR)], 7500, .22, rng, False, low=150), .0005, .15)
    return make


# ================================================================ the Old Ram
def hoof_tap(seed):
    """He tests the ground with a front hoof before every charge. One dull tap; three in a row, 0.4 s apart, are the warning."""
    def make():
        rng, y = np.random.default_rng(seed), np.zeros(int(.8 * SR))
        put(y, 0, edges(ring([54, 91, 143, 226, 338], [.9, 1, .8, .5, .25], [.30, .24, .17, .11, .07], .6, rng, .03), .0012, .15), 1, False)
        put(y, 0, puff(.14, rng, 110, 900, .020), .42, False)
        put(y, .004, puff(.10, rng, 1200, 5000, .014), .07, False)
        return edges(y, .0005, .2)
    return make


def hoof_step(seed):
    """One stride at full run. In the last phase his hooves make no sound, so this one has to be missed."""
    def make():
        rng, y = np.random.default_rng(seed), np.zeros(int(1.3 * SR))
        x = np.arange(int(.6 * SR)) / SR
        put(y, 0, edges(np.sin(TAU * np.cumsum(44 + 62 * np.exp(-x / .022)) / SR) * np.exp(-x / .085), .002, .1), 1, False)
        put(y, 0, edges(ring([88, 137, 211, 322], [.8, .6, .4, .22], [.26, .19, .13, .09], .7, rng, .03), .0015, .15), .55, False)
        put(y, 0, puff(.2, rng, 90, 800, .030), .45, False)
        for _ in range(16):  # clods he throws up, coming down behind him
            put(y, rng.uniform(.14, .75), puff(.06, rng, rng.uniform(160, 420), 1900, .009), .06 * rng.lognormal(0, .5), False)
        return edges(y, .0005, .3)
    return make


def snort(seed, seconds, start, hold):
    """Breath through a nose the size of a bucket: a rush of air, then nostrils that flutter as it runs out"""
    def make():
        rng, n = np.random.default_rng(seed), int((seconds + .2) * SR)
        t = np.arange(n) / SR
        u = np.clip(t / seconds, 0, 1)
        push = np.clip(t / start, 0, 1) ** 1.2 * (1 - u) ** hold
        flutter = .5 + .5 * np.sin(TAU * np.cumsum(np.interp(u, [0, 1], [36, 17]) * (1 + .12 * wander(n, 2401, rng))) / SR)
        def nose(lo, hi):
            return lambda f: band(lo, hi, 4)(f) * (.30 + sum(a / (1 + ((f - m) / 75) ** 2) for m, a in ((235, 1), (510, .9), (850, .7), (1260, .55), (1900, .4))))
        y = sum(10 ** (db / 20) * noise(n, rng, nose(lo, hi)) * push ** power for lo, hi, db, power in
                [(90, 240, -6, 1.0), (220, 560, 0, 1.2), (500, 1150, -2, 1.6), (1050, 2500, -8, 2.1), (2300, 6500, -15, 2.7)])
        chest = sum(k ** -.8 * np.sin(k * TAU * np.cumsum(58 * (1 - .22 * u) * (1 + .03 * wander(n, 1201, rng))) / SR + k) for k in range(1, 7))
        return edges((y + .34 * chest * push ** 1.3) * (1 - np.interp(u, [0, .25, 1], [.10, .45, .85]) * flutter ** 1.4), .003, .12)
    return make


def horn_scrape(seed):
    """He winds up to swing, and the tip of a horn drags through the turf: grass tears and earth grinds"""
    def make():
        seconds, rng = .80, np.random.default_rng(seed)
        n = int((seconds + .25) * SR)
        t = np.arange(n) / SR
        speed = np.sin(np.pi * np.clip(t / seconds, 0, 1) ** .85) ** 1.1
        judder = np.clip(np.sin(TAU * np.cumsum((20 + 38 * speed) * (1 + .15 * wander(n, 1201, rng))) / SR), 0, 1) ** 1.6
        def horn(lo, hi):
            return lambda f: band(lo, hi, 4)(f) * (.5 + sum(1 / (1 + ((f - m) / 70) ** 2) for m in (330, 610, 990)))
        y = noise(n, rng, horn(90, 480)) * speed ** 1.1 * (.35 + .65 * judder)
        y += .60 * noise(n, rng, horn(420, 1700)) * crackle(n, rng, .65, 9) * speed ** 1.5
        y += .26 * noise(n, rng, band(1800, 6800, 4)) * crackle(n, rng, .8, 5) * speed ** 1.9
        for _ in range(26):  # roots of the grass letting go
            at, p, d = seconds * rng.beta(2.2, 2.0), rng.uniform(700, 3600), rng.uniform(.002, .007)
            s = np.arange(int(d * 7 * SR)) / SR
            put(y, at, edges(np.sin(TAU * p * s) * np.exp(-s / d), .0003, .002), .9 * min(1, rng.lognormal(-.9, .6)), False)
        return edges(np.tanh(y / 3.2), .01, .15)
    return make


def roof_hum(harsh):
    """The steel under the middle of the roof, shaken by his hooves. It hums on the home note of his music (E).
    harsh: more than twelve people are standing on it, and the plates have started to rattle"""
    def make():
        n, rng = 16 * SR, np.random.default_rng(61)
        t = np.arange(n) / SR
        y = np.zeros(n)
        for p, a in ((41.2, .40), (82.4, 1), (82.7, .34), (123.6, .34), (164.8, .56), (165.2, .20), (246.9, .26), (247.3, .10), (329.6, .17), (392.0, .07), (493.9, .055), (659.3, .03)):
            p = round(p * 16) / 16  # whole turns, so the loop meets itself
            y += a * (1 + .13 * tide(n, rng, [(1, 1), (2, .7), (3, .5)])) * np.sin(TAU * p * t + rng.uniform(0, TAU))
        air = .05 * noise(n, rng, band(70, 420, 3))
        if not harsh:
            return y + air
        knock = np.clip(y / np.abs(y).max() - .30, 0, 1) ** .6  # the plates touch at the top of every swing
        f = np.fft.rfftfreq(n, 1 / SR)
        plate = sum(a / (1 + ((f - m) / 60) ** 2) for m, a in ((1187, 1), (1743, .9), (2390, .8), (3310, .6), (4480, .35))) + .05 * band(900, 5200, 3)(f)
        rattle = np.fft.irfft(np.fft.rfft(knock * (1 + .5 * noise(n, rng, band(5, 60, 2)))) * plate * band(800, 7000, 4)(f), n)
        return .8 * y + air + 1.15 * rattle / rattle.std() * y.std() * .5
    return make


def gust(seed, seconds):
    """Wind through the steel at the top of the tower. It swells, holds, and then stops dead: the moment it stops is the warning."""
    def make():
        rng, n = np.random.default_rng(seed), int(seconds * SR)
        x = np.arange(n) / SR
        speed = np.clip(x / 1.3, 0, 1) ** 1.3 * (1 + .16 * wander(n, 48001, rng) * np.clip(x - .8, 0, 1)) * np.clip((seconds - x) / .32, 0, 1) ** 1.2
        speed = np.clip(speed, 0, None)
        y = np.zeros(n)
        for lo, hi, db, power in [(70, 170, -1, 1.2), (160, 380, 0, 1.5), (360, 820, -4, 1.9), (800, 1800, -11, 2.4), (1700, 4200, -18, 2.9)]:
            y += 10 ** (db / 20) * noise(n, rng, band(lo, hi)) * speed ** power
        m = n // 48 + 2
        for f0, amount in ((331, .55), (496, .40), (745, .20)):  # beams that whistle, rising with the wind
            a, b = (np.interp(np.arange(n) / 48, np.arange(m), wander(m, 61, rng)) for _ in range(2))
            p = np.cumsum(f0 * (.80 + .24 * speed)) / SR * TAU
            y += amount * speed ** 2.6 * (a * np.sin(p) + b * np.cos(p))
        return edges(y, .05, .02)
    return make


def iron_bell_falls():
    """The bell with no clapper lands on the steel: one dull knock"""
    rng, y = np.random.default_rng(31), np.zeros(int(4.0 * SR))
    put(y, 0, edges(ring([271, 402, 548, 717, 955, 1284], [1, .85, .6, .42, .26, .15], [.40, .33, .27, .2, .15, .1], .8, rng, .004), .0008, .2), 1, False)
    put(y, 0, edges(ring([63, 101, 152, 214], [1, .7, .45, .25], [1.9, 1.5, 1.1, .8], 3.2, rng, .004), .002, .6), .55, False)
    put(y, 0, puff(.04, rng, 200, 2600, .005), .5, False)
    return edges(y, .0005, .8)


SOUNDS = {  # name: (how to make it, peak in dB)
    'hill-wind': (hill_wind, -9), 'tree-leaves': (tree_leaves, -8), 'birds': (birds, -8), 'birds-fly-up': (birds_fly_up, -7), 'sheep': (sheep, -7),
    'goat-bells-grazing': (grazing_bells, -6), 'goat-bells-walking': (walking_bells, -6), 'wood-chopping': (chopping, -8),
    **{f'guitar-note-{i}': (guitar_note(p, 40 + i), -9) for i, p in enumerate(['A4', 'E5', 'D5', 'G4', 'B4'], 1)},
    'flock-running': (flock_running, -4), 'roots-tearing': (roots_tearing, -4), 'ground-falls': (ground_falls, -2),
    **{f'tap-{k}-{i}': (tap(k, 50 + 10 * j + i), -4) for j, k in enumerate(['board-solid', 'board-hollow', 'turf-solid', 'turf-hollow']) for i in (1, 2, 3)},
    'tower-creak-1': (creak(20, 1.5, 24, 62), -6), 'tower-creak-2': (creak(21, .9, 40, 95), -7), 'tower-creak-3': (creak(22, 2.2, 14, 38), -6),
    'tower-steel-1': (steel_groan(23, 1.0), -4), 'tower-steel-2': (steel_groan(24, 1.32), -5),
    'goat-bells-few': (few_bells, -8.3), 'fence-mending': (fence_mending, -8), 'shutter-1': (shutter(100), -8), 'shutter-2': (shutter(103), -8),
    'lamb-bleat-1': (lamb(111, [(.02, 338, .44, 1)]), -8), 'lamb-bleat-2': (lamb(112, [(.02, 356, .62, 1)]), -8), 'lamb-bleat-3': (lamb(113, [(.02, 322, .30, .7), (.46, 345, .52, 1)]), -8),
    'ewe-call-1': (lamb(121, [(.02, 186, 1.05, 1)], 1.04), -7), 'ewe-call-2': (lamb(122, [(.02, 198, .55, .8), (.86, 178, 1.15, 1)], 1.04), -7),
    'lamb-lost-1': (lamb(114, [(.02, 384, .98, 1)]), -7), 'lamb-lost-2': (lamb(115, [(.02, 366, .66, .8), (1.05, 402, 1.12, 1)]), -7),
    'burr-whine-1': (burr(71, [], [(.02, 820, .42, .75), (.56, 900, .66, 1)]), -8),
    'burr-whine-2': (burr(72, [.02, .20], [(.50, 790, .30, .6), (.88, 850, .34, .8), (1.32, 930, .70, 1)]), -8),
    'burr-whine-3': (burr(73, [], [(.02, 870, 1.05, 1)]), -8),
    **{f'lantern-clink-{i}': (clink(74 + i), -9) for i in (1, 2, 3)}, **{f'root-beetle-{i}': (root_beetle(94 + i), -8) for i in (1, 2, 3)},
    **{f'boss-hoof-tap-{i}': (hoof_tap(80 + i), -4) for i in (1, 2, 3)}, **{f'boss-hoof-step-{i}': (hoof_step(90 + i), -3) for i in (1, 2, 3)},
    'boss-snort-short-1': (snort(84, .46, .012, 1.7), -5), 'boss-snort-short-2': (snort(85, .41, .014, 1.6), -5),
    'boss-snort-long-1': (snort(86, 1.30, .13, 1.25), -5), 'boss-snort-long-2': (snort(87, 1.20, .17, 1.20), -5),
    'boss-horn-scrape-1': (horn_scrape(88), -6), 'boss-horn-scrape-2': (horn_scrape(89), -6), 'roof-hum': (roof_hum(False), -9), 'roof-hum-harsh': (roof_hum(True), -7),
    'boss-gust-1': (gust(25, 7.0), -4), 'boss-gust-2': (gust(26, 9.0), -4), 'boss-gust-3': (gust(27, 11.0), -4), 'iron-bell-falls': (iron_bell_falls, -3),
}


def save(path, x):
    """16-bit, mono or stereo, with a whisper of dither"""
    x = x if x.ndim == 2 else x[:, None]
    rng, u = np.random.default_rng(0), lambda v, k: int(v).to_bytes(k, 'little')
    b = np.clip(np.round(x * 32767 + rng.uniform(-.5, .5, x.shape) + rng.uniform(-.5, .5, x.shape)), -32768, 32767).astype('<i2').tobytes()
    c = x.shape[1]
    path.write_bytes(b'RIFF' + u(36 + len(b), 4) + b'WAVEfmt ' + u(16, 4) + u(1, 2) + u(c, 2) + u(SR, 4) + u(SR * 2 * c, 4) + u(2 * c, 2) + u(16, 2) + b'data' + u(len(b), 4) + b)


if __name__ == '__main__':
    folder = HERE / 'out' / 'sounds'
    folder.mkdir(parents=True, exist_ok=True)
    for name in sys.argv[1:] or SOUNDS:
        make, top = SOUNDS[name]
        x = level(make(), top)
        save(folder / f'{name}.wav', x)
        print(f'{name}: {len(x) / SR:.2f} s, {"stereo" if x.ndim == 2 else "mono"}')
