"""Adds the sounds of the hand drill to src/sounds/effects.bin, or replaces them there. The recordings are CC0, see CREDITS.md.
Run: python3 -I tools/drillsounds.py <folder with the unpacked 68-workshop-sounds>. Needs numpy and ffmpeg."""
import json, os, subprocess, sys
import numpy as np

R, PAD = 32000, 0.1
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILES = {n: os.path.join(d, n) for d, _, names in os.walk(sys.argv[1]) for n in names}
rng = np.random.default_rng(11)


def take(name, start, long, low=30, high=15000):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(start), '-t', str(long), '-i', FILES[f'workshop - {name}.wav'], '-af', f'highpass=f={low},lowpass=f={high}', '-ac', '1', '-ar', str(R), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, 'f4').astype(float)
    return a / (np.abs(a).max() or 1)


def at(rate, a):
    """Slower and deeper below 1."""
    return np.interp(np.arange(0, len(a) - 1, rate), np.arange(len(a)), a)


def shape(a, low, high):
    f = np.fft.rfftfreq(len(a), 1 / R)
    return np.fft.irfft(np.fft.rfft(a) / np.sqrt(1 + (low / np.maximum(f, 1)) ** 4) / np.sqrt(1 + (f / high) ** 4), len(a))


def even(a):
    """Take out slow swells, so a loop does not pump."""
    n = R // 4
    return a / np.sqrt(np.convolve(a ** 2, np.ones(n) / n, 'same') + 1e-6)


unit = lambda a: a / (np.sqrt((a ** 2).mean()) + 1e-9)
def loud(a, target=-20.0, peak=0.84):
    return np.tanh(unit(a) * 10 ** (target / 20) / peak) * peak


def loop(a, blend=0.35, target=-20.0):
    n = int(blend * R); t = np.linspace(0, np.pi / 2, n); body = a[:len(a) - n].copy()
    body[:n] = a[:n] * np.sin(t) + a[len(a) - n:] * np.cos(t)
    body = loud(body, target); p = int(PAD * R)
    return np.concatenate([body[-p:], body, body[:p]]), [PAD, round(PAD + len(body) / R, 4)]


def ends(a, fade):
    a = a.copy(); n = int(fade * R); a[:160] *= np.linspace(0, 1, 160); a[-n:] *= np.linspace(1, 0, n) ** 1.5
    return a / np.abs(a).max() * 0.8


# The motor: a real drill at under half its speed. That turns the whine of a small drill into the growl of a big one.
SLOW = 0.42
motor = even(shape(at(SLOW, take('drill long', 0.75, 2.1)), 70, 3800))
t = np.arange(len(motor)) / R
motor = unit(motor) + 0.5 * np.sin(2 * np.pi * 56 * t + 0.6 * np.sin(2 * np.pi * 28 * t)) + 0.22 * np.sin(2 * np.pi * 112 * t)

# The hammer inside: about 27 blows a second, steel on stone, and every blow a little different.
blows = [take(n, s, 0.07, 500, 9000) for n, s in [('metal hammering 3', 0.0), ('metal hammering', 0.4), ('more metal hammering', 0.45), ('dull hammering', 0.0)]]
blows = [b[max(0, np.abs(b).argmax() - 24):] for b in blows]
LONG, EVERY = 4.6, 1 / 27
hammer, when = np.zeros(int((LONG + 0.2) * R)), 0.01
while when < LONG:
    i, n = int(when * R), int(0.045 * R); k = np.arange(n) / R; hard = rng.uniform(0.72, 1)
    thump = np.sin(2 * np.pi * np.cumsum(72 + 110 * np.exp(-k / 0.006)) / R) * np.exp(-k / 0.011)
    crack = rng.normal(size=n) * np.exp(-k / 0.0035) * 0.4
    grit = rng.normal(size=n) * np.exp(-k / 0.016) * (rng.random(n) < 0.16) * 0.5
    b = blows[rng.integers(len(blows))]; b = at(rng.uniform(0.62, 0.8), b)[:n]; b = np.pad(b, (0, n - len(b))) * np.exp(-k / 0.008)
    hammer[i:i + n] += hard * (1.0 * thump + 0.75 * crack + 0.6 * grit + 0.9 * b)
    when += EVERY * rng.uniform(0.95, 1.05)
hammer = shape(hammer[:int(LONG * R)], 45, 6500)

# Running down when the trigger is let go: the same drill, as it really stops.
stop = shape(at(SLOW * 1.25, take('drill long', 2.85, 0.95)), 70, 3800)
CLIPS = {'drillMotor': loop(motor), 'drillHammer': loop(hammer, 0.08), 'drillStart': (ends(shape(at(SLOW * 1.3, take('drill long', 0.08, 0.34)), 70, 3800), 0.3), None), 'drillStop': (ends(stop, 0.8), None)}

place = os.path.join(HERE, 'src', 'sounds')
index = json.load(open(os.path.join(place, 'index.json')))
old = open(os.path.join(place, 'effects.bin'), 'rb').read()
# Everything else keeps its bytes, wherever these were before.
kept, data = {}, b''
for name, v in index['effects'].items():
    if name not in CLIPS:
        kept[name] = [len(data), *v[1:]]
        data += old[v[0]:v[0] + v[1]]
for name, (a, go) in CLIPS.items():
    mp3 = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '64k', '-map_metadata', '-1', '-id3v2_version', '0', '-f', 'mp3', '-'], input=a.astype('f4').tobytes(), capture_output=True, check=True).stdout
    kept[name] = [len(data), len(mp3), *(go or [])]
    data += mp3
    print(name, f'{len(a) / R:.2f} s', len(mp3), 'loudness', f'{20 * np.log10(np.sqrt((a ** 2).mean())):.1f} dB')
index['effects'] = kept
open(os.path.join(place, 'effects.bin'), 'wb').write(data)
json.dump(index, open(os.path.join(place, 'index.json'), 'w'), separators=(',', ':'))
