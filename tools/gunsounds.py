"""Adds the sounds of the weapons to src/sounds/effects.bin, or replaces them there. The recordings are CC0, see CREDITS.md.
Run: python3 -I tools/gunsounds.py <folder with the unpacked downloads>. Needs numpy and ffmpeg."""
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
CLIPS = {
    'gunSmall': mix(0.62, (0.9, 0, take('2220Magnum.wav', 0.205, 0.45)), (0.7, 0, sweep(210, 62, 0.3, 0.03)), (0.35, 0.004, take('bang_05.ogg', 0.05, 0.55, high=5000))),
    'gunFast0': mix(0.4, (0.8, 0, take('2220Pistol.wav', 0.125, 0.3)), (0.75, 0, sweep(230, 74, 0.2, 0.022)), (0.4, 0, take('shot_03.ogg', 0, 0.26, high=6000)), tail=0.15),
    'gunFast1': mix(0.4, (0.8, 0, take('2220Pistol.wav', 0.925, 0.3)), (0.75, 0, sweep(220, 70, 0.2, 0.022)), (0.4, 0, take('shot_01.ogg', 0, 0.3, high=6000)), tail=0.15),
    'gunBig': mix(0.95, (0.9, 0, take('shotty.wav', 0.105, 0.55)), (0.8, 0, take('bang_03.ogg', 0.05, 0.9)), (0.7, 0, sweep(150, 42, 0.5, 0.05)), (0.3, 0, take('cannon_01.ogg', 0.075, 0.8)), push=1.9, tail=0.35),
    'gunPump': mix(0.46, (0.9, 0, take('shotguncock_0.wav', 0.0, 0.46, low=120)), push=1.0),
    'gunRack': mix(0.55, (0.9, 0, take('Rack.mp3', 0.56, 0.55, low=150)), push=1.0),
    'gunReload': mix(1.35, (0.9, 0, take('reload.wav', 0.1, 1.3, low=120)), push=1.0),
    'gunShells': mix(1.4, (0.9, 0, take('First Shell.mp3', 0.3, 0.65, low=120)), (0.9, 0.7, take('Subsequent Shells.mp3', 0.62, 0.65, low=120)), push=1.0),
    'gunPlasma': mix(1.0, (0.6, 0, sweep(1500, 90, 0.8, 0.09, 1.8)), (0.35, 0, sweep(2900, 160, 0.5, 0.06, 3)), (0.5, 0, sweep(120, 38, 0.8, 0.12)), (0.45, 0, take('cannon_04.ogg', 0, 0.9)), (0.12, 0, hiss(0.9, 0.16)), push=1.5, tail=0.4),
    'gunBurst': mix(1.7, (0.9, 0, at(0.8, take('cannon_02.ogg', 0, 1.3))), (0.6, 0, sweep(110, 30, 1.2, 0.16)), (0.3, 0.01, sweep(900, 70, 1.1, 0.12, 4)), (0.14, 0.02, hiss(1.5, 0.35)), push=1.8, tail=0.7),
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
