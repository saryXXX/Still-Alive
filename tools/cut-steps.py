"""Cuts single footsteps out of free recordings (all CC0) and packs them into one small file.

    python tools/cut-steps.py <folder with the Red Library recordings> <folder with the unpacked Kenney Impact Sounds>

R10-05 and R10-14 come from https://archive.org/details/Red_Library_Footsteps_1, the carpet from https://kenney.nl/assets/impact-sounds.
Needs numpy, scipy and ffmpeg. Writes public/sound/steps.sound (an MP3) and src/audio/steps.json.
"""
import json, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.signal import butter, istft, sosfiltfilt, stft

ROOT, RATE = Path(__file__).resolve().parent.parent, 32000
#: Length of one step in the file, and the silence before it.
SLOT, LEAD = 0.5, 0.04
#: Seconds at which clean steps begin: nothing else sounds just before or after them.
TILE = [2.43, 4.04, 5.57, 20.02, 20.80, 21.53, 22.30]
WOOD = [3.10, 3.55, 4.53, 5.03, 5.44, 6.24]

def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'quiet', '-i', str(path), '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, np.float32).astype(float)

def cut_below(x, hz): return sosfiltfilt(butter(2, hz, 'high', fs=RATE, output='sos'), x)
def cut_above(x, hz): return sosfiltfilt(butter(2, hz, 'low', fs=RATE, output='sos'), x)

def without_hiss(x):
    """Learns the hiss of the tape from its quiet moments and takes it away, note by note."""
    _, _, z = stft(x, RATE, nperseg=512, noverlap=384)
    power = np.abs(z) ** 2
    total = power.sum(0)
    low, high = np.percentile(total[total > np.percentile(total, 99) * 1e-7], [2, 18])
    hiss = power[:, (total >= low) & (total <= high)].mean(1) * 2.2
    keep = np.clip(1 - hiss[:, None] / np.maximum(power, 1e-20), 0.03, 1)
    for axis in (1, 0): keep = np.apply_along_axis(lambda g: np.convolve(g, np.ones(3) / 3, 'same'), axis, keep)
    return istft(z * keep, RATE, nperseg=512, noverlap=384)[1][:len(x)]

def loudness(x):
    """Of the loudest 60 milliseconds, which is about what an ear notices of a knock."""
    n = int(0.06 * RATE)
    return np.sqrt(np.convolve(x ** 2, np.ones(n) / n, 'valid').max())

def place(x, level):
    """Starts exactly on the first contact, dies away before the next step, and has the loudness asked for."""
    start = int(np.argmax(np.abs(x) > np.abs(x).max() * 0.06))
    x = x[max(0, start - int(0.003 * RATE)):][:int(0.4 * RATE)].copy()
    n, up = len(x), int(0.0015 * RATE)
    x[:up] *= np.linspace(0, 1, up)
    fall = np.arange(n) / RATE
    x *= np.clip((n / RATE - fall) / 0.16, 0, 1) ** 1.5
    x *= level / loudness(x)
    top = np.abs(x).max()
    # Rounds off a very sharp heel instead of cutting it.
    if top > 0.7: x = np.tanh(x / 0.7) * 0.7
    out = np.zeros(int(SLOT * RATE))
    at = int(LEAD * RATE)
    out[at:at + n] = x
    return out

def soften(x, seconds):
    x, n = x.copy(), int(seconds * RATE)
    x[:n] *= np.sin(np.linspace(0, np.pi / 2, n)) ** 2
    return x

def recording(folder, key, times):
    clean = without_hiss(cut_below(load(next(Path(folder).glob(key + '*.wav'))), 55))
    return [clean[int((t - 0.03) * RATE):int((t + 0.42) * RATE)] for t in times]

red, kenney = sys.argv[1], Path(sys.argv[2])
wood, tile = recording(red, 'R10-14', WOOD), recording(red, 'R10-05', TILE)
pile = [cut_below(load(kenney / 'Audio' / f'footstep_carpet_00{i}.ogg'), 60) for i in range(5)]
soft = []
for i in range(6):
    # On a carpet the floor below still carries the weight, but only as a dull thud. Heel first, then the sole.
    x = np.zeros(int(0.42 * RATE))
    heel, toe = pile[i % 5], pile[(i * 2 + 1) % 5]
    x[:len(heel)] += soften(cut_above(heel, 2600), 0.004) / loudness(heel)
    late = int((0.085 + 0.012 * (i % 3)) * RATE)
    x[late:late + len(toe)] += soften(cut_above(toe, 1900), 0.012) / loudness(toe) * 0.45
    body = cut_above(wood[i], 260)[int(0.03 * RATE) - 60:]
    x[:len(body)] += (body / loudness(body) * 0.7)[:len(x)]
    soft.append(x)

names, slots = {}, []
for name, steps, level in (('stepWood', wood, 0.2), ('stepStone', tile, 0.2), ('stepSoft', soft, 0.15)):
    names[name] = len(steps)
    slots += [place(x, level) for x in steps]
(ROOT / 'public/sound').mkdir(exist_ok=True)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '80k', '-f', 'mp3', str(ROOT / 'public/sound/steps.sound')],
               input=np.concatenate(slots).astype(np.float32).tobytes(), check=True)
(ROOT / 'src/audio/steps.json').write_text(json.dumps({'slot': SLOT, 'lead': LEAD, 'names': names}) + '\n', encoding='utf8')
if len(sys.argv) > 3: np.save(sys.argv[3], np.array(slots))
