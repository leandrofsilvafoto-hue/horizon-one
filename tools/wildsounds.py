"""Adds the voices of the creatures to src/sounds/effects.bin, or replaces them there. The recordings are CC0, see CREDITS.md.
Run: python3 -I tools/wildsounds.py <folder with the unpacked downloads>. Needs numpy and ffmpeg.
Run it again after gunsounds.py, which cuts off everything behind its own."""
import json, os, subprocess, sys
import numpy as np

R = 32000
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILES = {n: os.path.join(d, n) for d, _, names in os.walk(sys.argv[1]) for n in names if '__MACOSX' not in d}


def take(name, start, long, low=30, high=15000):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(start), '-t', str(long), '-i', FILES[name], '-af', f'highpass=f={low},lowpass=f={high}', '-ac', '1', '-ar', str(R), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, 'f4').astype(float)
    return a / (np.abs(a).max() or 1)


def at(rate, a):
    """Slower and deeper below 1."""
    return np.interp(np.arange(0, len(a) - 1, rate), np.arange(len(a)), a)


def sweep(f0, f1, long, fall, wobble=0.0):
    t = np.arange(int(long * R)) / R
    f = f1 + (f0 - f1) * np.exp(-t / fall)
    return np.sin(2 * np.pi * np.cumsum(f) / R + wobble * np.sin(2 * np.pi * 61 * t)) * np.exp(-t / (long / 5))


def mix(long, *layers, push=1.6, tail=0.12):
    out = np.zeros(int(long * R))
    for gain, wait, a in layers:
        i = int(wait * R)
        a = a[:len(out) - i]
        out[i:i + len(a)] += a * gain
    out = np.tanh(out * push)
    n = int(tail * R)
    out[-n:] *= np.linspace(1, 0, n) ** 2
    return out / np.abs(out).max() * 0.92


rng = np.random.default_rng(7)
hiss = lambda long, fall: rng.normal(size=int(long * R)) * np.exp(-np.arange(int(long * R)) / R / fall) * 0.4
def creak(f, long, rate=30):
    """Chitin: a row of dry clicks that slows down."""
    out = np.zeros(int(long * R)); t = 0.0
    while t < long - 0.03:
        i = int(t * R); n = int(0.012 * R)
        out[i:i + n] += np.sin(2 * np.pi * f * (0.8 + 0.4 * rng.random()) * np.arange(n) / R) * np.exp(-np.arange(n) / R / 0.002) * (1 - t / long)
        t += (0.6 + 0.8 * rng.random()) / rate * (1 + 2 * t / long)
    return out


CLIPS = {
    'beastHiss0': mix(1.1, (0.9, 0, at(0.72, take('alien_01.ogg', 0, 1))), (0.5, 0.05, at(0.8, take('bug_01.ogg', 0, 1))), (0.35, 0, creak(1900, 1.0)), (0.25, 0, hiss(1.0, 0.3))),
    'beastHiss1': mix(1.15, (0.9, 0, at(0.74, take('alien_03.ogg', 0, 1))), (0.5, 0.08, at(0.75, take('bug_02.ogg', 0, 1))), (0.35, 0.1, creak(1600, 1.0)), (0.2, 0, hiss(1.0, 0.25))),
    'beastBite0': mix(0.42, (0.9, 0, take('eat_02.ogg', 0, 0.4)), (0.6, 0, at(0.8, take('bug_03.ogg', 0, 0.35))), (0.5, 0, creak(2300, 0.15, 90)), push=2.0),
    'beastBite1': mix(0.48, (0.9, 0, take('eat_04.ogg', 0, 0.45)), (0.6, 0, at(0.85, take('bug_04.ogg', 0, 0.4))), (0.5, 0.02, creak(2000, 0.18, 90)), push=2.0),
    'beastSpit': mix(0.8, (0.9, 0, at(0.8, take('spit_02.ogg', 0, 0.68))), (0.5, 0, at(0.9, take('alien_05.ogg', 0, 0.45))), (0.3, 0.08, hiss(0.6, 0.12)), (0.3, 0, sweep(420, 120, 0.4, 0.08))),
    'beastSplash': mix(1.2, (0.9, 0, at(0.9, take('burble_02.ogg', 0, 0.92))), (0.4, 0.02, hiss(1.1, 0.35)), (0.4, 0, sweep(240, 70, 0.3, 0.04))),
    'beastDie0': mix(1.5, (0.9, 0, at(0.85, take('monster_07.ogg', 0, 1.13))), (0.6, 0.05, at(0.55, take('alien_04.ogg', 0, 0.72))), (0.35, 0.3, creak(1300, 1.1, 24)), (0.3, 0, sweep(160, 50, 0.6, 0.1)), tail=0.3),
    'beastDie1': mix(1.4, (0.9, 0, at(0.62, take('alien_02.ogg', 0, 0.78))), (0.55, 0.1, at(0.6, take('bug_02.ogg', 0, 0.57))), (0.35, 0.25, creak(1500, 1.0, 26)), (0.3, 0, sweep(190, 60, 0.5, 0.08)), tail=0.3),
    'beastRoar': mix(2.3, (0.9, 0, at(0.5, take('roar_02.ogg', 0, 0.9))), (0.8, 0.05, at(0.58, take('monster_04.ogg', 0, 1.27))), (0.6, 0, sweep(95, 34, 2.0, 0.5, 0.8)), (0.25, 0.2, creak(700, 1.6, 20)), push=2.0, tail=0.5),
}

place = os.path.join(HERE, 'src', 'sounds')
index = json.load(open(os.path.join(place, 'index.json')))
data = open(os.path.join(place, 'effects.bin'), 'rb').read()
# They are always the last ones, so an earlier run is cut off first.
mine = [v[0] for k, v in index['effects'].items() if k in CLIPS]
if mine:
    data = data[:min(mine)]
    index['effects'] = {k: v for k, v in index['effects'].items() if v[0] < min(mine)}
assert len(data) == max(v[0] + v[1] for v in index['effects'].values())
for name, a in CLIPS.items():
    mp3 = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-q:a', '4', '-map_metadata', '-1', '-id3v2_version', '0', '-f', 'mp3', '-'], input=a.astype('f4').tobytes(), capture_output=True, check=True).stdout
    index['effects'][name] = [len(data), len(mp3)]
    data += mp3
    print(name, f'{len(a) / R:.2f} s', len(mp3), 'loudness', f'{20 * np.log10(np.sqrt((a ** 2).mean())):.1f} dB')
open(os.path.join(place, 'effects.bin'), 'wb').write(data)
json.dump(index, open(os.path.join(place, 'index.json'), 'w'), separators=(',', ':'))
