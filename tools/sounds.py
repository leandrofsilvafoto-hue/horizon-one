"""Makes the two sound packs in src/sounds from the free recordings listed in CREDITS.md.

python tools/sounds.py <folder of effects> <folder of orchestra samples>      (needs numpy and ffmpeg)

A pack is many small mp3 files one after the other, and index.json says where each begins. Loops are blended
into themselves, with a little extra at both ends, so the gap an mp3 has at its start is never heard.
"""
import json, os, subprocess, sys
import numpy as np

SR = 32000
FX, BAND = sys.argv[1], sys.argv[2]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'sounds')
PAD = 0.1
rng = np.random.default_rng(7)

def load(path, start=0.0, long=None):
    cut = ['-ss', str(start)] + (['-t', str(long)] if long else [])
    raw = subprocess.run(['ffmpeg', '-v', 'error', *cut, '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)
def fx(name, *a): return load(os.path.join(FX, name), *a)
def rms(d): return np.sqrt((d ** 2).mean()) + 1e-12
def db(x): return 10 ** (x / 20)
def shape(d, low=None, high=None):
    """Keep what lies between low and high, in hertz, with soft edges."""
    f = np.fft.rfftfreq(len(d), 1 / SR); s = np.fft.rfft(d)
    if low: s *= 1 / np.sqrt(1 + (low / np.maximum(f, 1)) ** 4)
    if high: s *= 1 / np.sqrt(1 + (f / high) ** 4)
    return np.fft.irfft(s, len(d))
def speed(d, k):
    """Faster and higher (k over 1), or slower and deeper."""
    return np.interp(np.arange(0, len(d) - 1, k), np.arange(len(d)), d)
def level(d, target=-20.0, peak=-1.5):
    d = d * db(target) / rms(d)
    return np.tanh(d / db(peak)) * db(peak) if np.abs(d).max() > db(peak) else d

def loop(d, blend=0.4, target=-20.0):
    """Blend the end into the beginning."""
    n = int(blend * SR); n = min(n, len(d) // 3)
    t = np.linspace(0, np.pi / 2, n); body = d[:len(d) - n].copy()
    body[:n] = d[:n] * np.sin(t) + d[len(d) - n:] * np.cos(t)
    body = level(body, target); p = int(PAD * SR)
    return np.concatenate([body[-p:], body, body[:p]]), [PAD, PAD + len(body) / SR]
def shot(d, peak=-3.0, fade=0.04, most=None):
    on = np.argmax(np.abs(d) > np.abs(d).max() * 0.02); d = d[max(0, on - 60):].copy()
    if most: d = d[:int(most * SR)]
    n = min(len(d), int((fade if not most else max(fade, most * 0.35)) * SR)); d[-n:] *= np.linspace(1, 0, n) ** 1.5
    end = len(d) - np.argmax(np.abs(d[::-1]) > np.abs(d).max() * 0.002)
    d = d[:end]
    return d * db(peak) / np.abs(d).max()
def rain_of(pieces, long, every, low=0.8, high=1.25):
    """Many short recordings laid over each other at random, for a long texture out of short ones."""
    out = np.zeros(int((long + 3) * SR)); at = 0.0
    while at < long + 1.5:
        p = speed(pieces[rng.integers(len(pieces))], rng.uniform(low, high)); i = int(at * SR); p = p[:len(out) - i]
        out[i:i + len(p)] += p * rng.uniform(0.6, 1); at += rng.exponential(every)
    return out[int(0.5 * SR):int((long + 0.5) * SR)]
def soft(p):
    n = len(p) // 3; q = p.copy(); q[:n] *= np.sin(np.linspace(0, np.pi / 2, n)); q[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)); return q

W = 'workshop/workshop/workshop - '
steam = [fx(f'steam/steam hisses - Marker #{i}.wav', 0, 0.82) for i in range(1, 6)]
effects, made = {}, {}
def add_loop(name, d, **k): made[name] = loop(d, **k)
def add(name, d, **k): made[name] = (shot(d, **k), None)

# Engines
rocket = fx('rocket/rocket_engine.001.wav')
add_loop('rocket', rocket)
add_loop('roar', shape(fx('sfx2/sfx100v2_loop_machine_04.ogg'), 180, 9000))
add_loop('jet', shape(fx('scifi60/sfx_11a.ogg'), 200, 9000))
add_loop('hull', shape(fx('loops/ambient_01.ogg'), 35, 900), blend=1.5)
add_loop('deep', shape(fx('deep/deep_rumble.ogg', 20, 8), 30, 400), blend=1)
# Vehicles
add_loop('motor', shape(fx('scifi50/loop_machine_01.ogg'), 120, 5000))
add_loop('diesel', shape(fx('gen/loop_generator_1.mp3', 0.3, 4.6), 30, 1800))
add_loop('gravel', shape(fx('cavein/cave_in_-_starninjas_0.ogg', 0.5, 3.3), 90, 5000), blend=0.8)
# Drills
drill = fx(W + 'drill long.wav', 0.35, 3.0)
add_loop('drill', shape(drill, 150))
add_loop('pulse', shape(rain_of([soft(fx('crackle/crackleelectricityloop.wav'))], 4, 0.11, 0.7, 1.1), 200) / 1.0)
add_loop('hammerDrill', shape(fx(W + 'machine.wav', 1, 5.2), 60))
add_loop('grind', shape(fx('loops/machine_08.ogg'), 40), blend=0.3)
add_loop('rig', shape(fx('scifi50/loop_machine_02.ogg'), 40, 6000), blend=0.3)
for i, f in enumerate(['rock_hit_01', 'rock_falling_07', 'rock_falling_04', 'rock_falling_02']): add(f'rock{i}', fx(f'break75/bfh1_{f}.ogg'))
for i, f in enumerate(['glass_falling_01', 'glass_hit_01']): add(f'ice{i}', fx(f'break75/bfh1_{f}.ogg'), most=0.7)
for i, f in enumerate(['metal_hit_01', 'metal_hit_06']): add(f'ore{i}', fx(f'break75/bfh1_{f}.ogg'))
# The planet
add_loop('lava', shape(speed(fx('slime/loop_bubbles_02.ogg'), 0.5), 40, 2500), blend=1)
for i, f in enumerate(['bubble_01', 'bubble_02']): add(f'blob{i}', speed(fx(f'slime/{f}.ogg'), 0.5))
add_loop('steam', shape(rain_of([soft(p) for p in steam], 6, 0.09, 0.45, 0.9), 250, 11000), blend=1)
for i in (0, 2): add(f'gush{i // 2}', speed(steam[i], 0.42))
add_loop('wind', shape(fx('wind/storm_arwen_2022.mp3', 60, 14), 60, 3500), blend=2.5)
add_loop('cave', shape(fx('loops/ambient_03.ogg'), 40, 1500), blend=1.5)
g = 'steps/Corsica_S-Walking_in_Snow/Corsica_S-Walking_on_snow_covered_gravel_'
for i, n in enumerate(['02', '05', '09', '12']): add(f'step{i}', shape(fx(f'{g}{n}.flac'), 60, 6000), most=0.45)
for i, n in enumerate(['01', '02']): add(f'floor{i}', fx(f'sfx2/sfx100v2_footstep_{n}.ogg'), most=0.35)
# Work
fire = shape(fx('fire/fire.wav', 3, 7), 40)
bed = speed(rocket, 1.3)[:7 * SR]; bed = np.resize(bed, len(fire))
add_loop('furnace', fire / rms(fire) + 0.55 * bed / rms(bed), blend=1)
add_loop('bench', shape(fx(W + 'machine.wav', 6.5, 6), 120, 6000), blend=0.6)
add_loop('pump', shape(fx('loops/pump_01.ogg'), 100, 5000))
add_loop('water', fx('sfx2/sfx100v2_loop_water_02.ogg', 0, 6), blend=0.8)
add_loop('hum', shape(fx('sfx2/sfx100v2_loop_machine_01.ogg', 0, 6), 40, 2500), blend=0.8)
add_loop('kitchen', shape(fx('boil2/cooking_without_cover_01_0.ogg', 1, 6), 120), blend=0.8)
for i, (f, a, b) in enumerate([('metal hammering 3', 0, 0.75), ('more metal hammering', 0.45, 0.42), ('low hammering', 0, 0.9), ('metal hammering', 0.4, 0.42)]): add(f'hammer{i}', fx(W + f + '.wav', a, b))
add('ratchet', fx(W + 'ratchet1.wav', 0, 1.3))
add('screw', fx(W + 'drill3.wav', 0.05, 1.7))
add('weld', shape(rain_of([soft(fx('crackle/crackleelectricityloop.wav'))], 1.3, 0.05, 0.9, 1.5), 500))
add('winch', fx('winch/winch - Marker #5.wav'))
add('scrape', fx(W + 'scrape5.wav', 0.2, 1.8))
add('clatter', fx(W + 'metal clatter.wav'), most=1.2)
# Ship, doors and the interface
add('thud', speed(fx('sfx1/slam_03.ogg'), 0.6))
add('clank', speed(fx('sfx1/slam_02.ogg'), 0.8))
add('boom', shape(fx('sfx2/sfx100v2_thunder_01.ogg', 0.6), 25, 700))
add('door', fx('sfx2/sfx100v2_door_03.ogg'))
add('air', fx('sfx2/sfx100v2_air_02.ogg'))
add('servo', fx('scifi60/sfx_16b.ogg'))
add('drop', fx('sfx2/sfx100v2_items_02.ogg'))
add('tap', fx('sfx1/switch_01.ogg'), peak=-6)
add('refuse', fx('sfx2/sfx100v2_misc_08.ogg'))
add('call', fx('scifi50/terminal_05.ogg'), peak=-6)
add('powerUp', fx('powerup/powerup.wav'))
add('powerDown', fx('powerdown/powerdown.wav'))

# The orchestra: a few notes of each instrument. The game moves them up and down to reach the ones between.
KEYS = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11}
def key(n): return KEYS[n[:-1]] + 12 * (int(n[-1]) + 2)
def note(path, long, target, hold=True, start=0.0):
    d = load(path)
    on = np.argmax(np.abs(d) > np.abs(d).max() * 0.05); d = d[max(0, on - int(0.02 * SR)):]
    if not hold: return shot(d, most=long, peak=target), None
    # Held notes: after the start, the sound goes round and round as long as the note lasts.
    a, n = int(1.6 * SR), int(1.2 * SR); d = d[:int(long * SR)].copy(); t = np.linspace(0, np.pi / 2, n)
    d *= db(target) / rms(d[a:]); d = np.clip(d, -0.98, 0.98)
    tail = d[len(d) - n:] * np.cos(t) + d[a - n:a] * np.sin(t)
    body = np.concatenate([d[:len(d) - n], tail]); p = int(PAD * SR)
    return np.concatenate([body, body[a:a + p]]), [a / SR + 0.02, len(body) / SR + 0.02]
S = 'Strings~Cello_Section~susvib~susvib_'
band = {}
for n in ['C1', 'G1', 'D2', 'A2', 'E3']: band[f'cello{key(n)}'] = note(f'{BAND}/{S}{n}_v3_1.wav', 5.2, -20)
for n in ['G2', 'D3', 'A3', 'E4', 'B4']: band[f'violin{key(n)}'] = note(f'{BAND}/Strings~Violin_Section~susVib~VlnEns_susVib_{n}_v1.wav', 6, -20)
for n in ['F#0', 'C1']: band[f'bass{key(n)}'] = note(f'{BAND}/Strings~Solo_Contrabass~SusVib~BKCtbss_SusVib_{n}_v1_rr1.wav', 5.5, -20)
for n in ['G1', 'D2', 'A2', 'C3']: band[f'horn{key(n)}'] = note(f'{BAND}/Brass~F_Horn~sus~MOHorn_sus_{n}_v2_1.wav', 5, -20)
for n in ['A#0', 'F1']: band[f'tuba{key(n)}'] = note(f'{BAND}/Brass~Tuba~sus~Tuba3_sus_{n}_v2_rr1_Mid.wav', 5, -20)
for n in ['C1', 'G1', 'D2', 'A2']: band[f'short{key(n) + (12 if n == "C1" else 0)}'] = note(f'{BAND}/Strings~Cello_Section~spic~spic_{n}_v2_RR1.wav', 0.9, -4, hold=False)
for i in (8, 12, 16, 20, 24, 28): band[f'piano{21 + 2 * i}'] = note(f'{BAND}/Keys~Upright_Piano~Player_dyn1_rr1_{i:03}.wav', 5, -4, hold=False)
P = 'VSCO_1_Percussion~'
band['drum'] = note(f'{BAND}/{P}drums~bass~bdrum_fff_1.wav', 3.5, -2, hold=False)
band['heart'] = note(f'{BAND}/{P}drums~bass~bdrum_mp_1.wav', 2, -4, hold=False)
band['timpani'] = note(f'{BAND}/Percussion~Timpani~Timpani3_Hit_v4_rr1_Sum.wav', 3, -2, hold=False)
roll = load(f'{BAND}/Percussion~Timpani~Rolls~Timpani2_Roll_v5_rr1_Sum.wav', 2, 5); band['roll'] = loop(roll, blend=1.2)
band['gong'] = note(f'{BAND}/{P}varMetal~Gong~gong_hit_f.wav', 8, -4, hold=False)
swell = load(f'{BAND}/{P}varMetal~Cymbals~susp~susp_hit_softmall_roll4_fff_long.wav', 5.0, 7.5); band['swell'] = (shot(swell, peak=-3, fade=1), None)

def pack(name, sounds):
    index, blob = {}, b''
    for k, (d, round_) in sounds.items():
        mp3 = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-q:a', '5', '-map_metadata', '-1', '-id3v2_version', '0', '-f', 'mp3', '-'], input=d.astype(np.float32).tobytes(), capture_output=True, check=True).stdout
        index[k] = [len(blob), len(mp3)] + ([round(x, 4) for x in round_] if round_ else []); blob += mp3
    open(f'{OUT}/{name}.bin', 'wb').write(blob)
    print(name, len(sounds), 'sounds', len(blob) // 1024, 'KB', round(sum(len(d) for d, _ in sounds.values()) / SR), 's')
    return index
json.dump({'effects': pack('effects', made), 'orchestra': pack('orchestra', band)}, open(f'{OUT}/index.json', 'w'), separators=(',', ':'))
