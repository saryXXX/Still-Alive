"""Turns photographed skies into one strip for the game, and works out how each of them lights what stands below.

python tools/pack-skies.py <folder with the .hdr files from polyhaven.com, 4k>

The sun and its glare are taken out, because the sun of the game moves. How bright the sky is at each height is taken
out as well, because hour and weather decide that. Clouds, colours and stars are left. 1 is "as bright as usual".
Needs: pip install numpy opencv-python pillow
"""
import json, sys
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

# Name in the game, file, how much of the glare around the sun is taken out.
SKIES = [('clear', 'kloofendal_43d_clear', 1), ('partly', 'kloofendal_48d_partly_cloudy', 1), ('overcast', 'kloofendal_overcast', 0.6), ('heavy', 'mud_road', 0.3),
         ('sunrise', 'qwantani_sunrise', 0.85), ('sunset', 'belfast_sunset', 0.85), ('dusk', 'qwantani_dusk_2', 0.7), ('night', 'qwantani_night', 1)]
WIDE, TALL, MOST = 2048, 512, 3.0
LUMA = np.array([0.2126, 0.7152, 0.0722], np.float32)

def smooth(values, width):
    kernel = np.hanning(width * 2 + 1); kernel /= kernel.sum()
    return np.convolve(np.pad(values, width, mode='edge'), kernel, 'valid')

def curve(where, values, bins, width):
    """Middle value of everything in each bin, without gaps or steps."""
    middle = np.full(bins, np.nan)
    at = np.clip((where * bins).astype(int), 0, bins - 1).ravel(); order = np.argsort(at); flat = values.ravel()[order]
    edges = np.searchsorted(at[order], np.arange(bins + 1))
    for i in range(bins):
        if edges[i + 1] > edges[i]: middle[i] = np.median(flat[edges[i]:edges[i + 1]])
    known = ~np.isnan(middle)
    return smooth(np.interp(np.arange(bins), np.flatnonzero(known), middle[known]), width)

def look_up(line, where):
    return np.interp(where * len(line) - 0.5, np.arange(len(line)), line)

def sky(folder, name, file, share):
    picture = cv2.imread(str(folder / f'{file}.hdr'), cv2.IMREAD_UNCHANGED)[:, :, ::-1].astype(np.float32)
    half = cv2.resize(picture[:picture.shape[0] // 2], (WIDE, TALL), interpolation=cv2.INTER_AREA)[::-1]
    light = half @ LUMA
    # The brightest place is the sun. It goes to the middle, which is where the shader expects it.
    soft = cv2.GaussianBlur(np.minimum(light, np.percentile(light, 99.9)), (0, 0), 12)
    row, column = np.unravel_index(np.argmax(soft), soft.shape)
    half, light = np.roll(half, WIDE // 2 - column, 1), np.roll(light, WIDE // 2 - column, 1)
    up = (np.arange(TALL) + 0.5) / TALL * np.pi / 2; round_ = ((np.arange(WIDE) + 0.5) / WIDE - 0.5) * 2 * np.pi
    up, round_ = np.meshgrid(up, round_, indexing='ij')
    high = up / (np.pi / 2); sun = up[row, 0]
    angle = np.arccos(np.clip(np.sin(up) * np.sin(sun) + np.cos(up) * np.cos(sun) * np.cos(round_), -1, 1)) / np.pi
    logs = np.log(np.maximum(light, 1e-5)); glare = np.zeros_like(logs)
    for _ in range(6):
        heights = curve(high, logs - glare, 128, 10); base = look_up(heights, high)
        around = curve(angle, logs - base, 180, 3); around -= np.median(around)
        glare = np.maximum(look_up(around, angle), 0)
    even = half / np.exp(base + glare * share)[..., None]
    if name == 'night':
        # Only stars and the milky way, without the lights of a far town.
        bright = even @ LUMA
        even = np.repeat((bright / cv2.GaussianBlur(np.minimum(bright, 1.6), (0, 0), 45) ** 0.85)[..., None], 3, 2)
    else:
        if name != 'dusk':
            # Where the sun itself was, the sky around it is continued.
            keep = np.clip((angle * 180 - 4) / 4, 0, 1)[..., None].astype(np.float32); tall = keep[..., 0]
            fill = cv2.GaussianBlur(np.minimum(even, 1.6) * keep, (0, 0), 14) / np.maximum(cv2.GaussianBlur(tall, (0, 0), 14), 1e-3)[..., None]
            even = even * keep + fill * (1 - keep)
        # Very bright places stay below white.
        bright = np.maximum(even @ LUMA, 1e-4); over = np.maximum(bright - 1.2, 0)
        even = even * (np.where(over > 0, 1.2 + 0.8 * (1 - np.exp(-over / 0.8)), bright) / bright)[..., None]
    # How the whole sky lights a wall: from everywhere, from above, and from the side of the sun. The disc is left out.
    dome = np.minimum(half, np.percentile(light, 99) * (half / np.maximum(light, 1e-5)[..., None])); area = np.cos(up)[..., None]
    total = (dome * area).sum((0, 1)); mean = float(total @ LUMA)
    above = (dome * area * np.sin(up)[..., None]).sum((0, 1)); side = (dome * area * (np.cos(up) * np.cos(round_))[..., None]).sum((0, 1))
    return np.clip(even, 0, MOST), [np.round(v / mean, 3).tolist() for v in (total, above, side)]

def main():
    folder = Path(sys.argv[1]); strips, lights = [], {}
    for name, file, share in SKIES:
        even, light = sky(folder, name, file, share); lights[name] = light
        strips.append(np.round(np.sqrt(even / MOST) * 255).astype(np.uint8)); print(name, light)
    strip = np.vstack(strips)
    Image.fromarray(strip).save('public/world/skies.webp', quality=88, method=6)
    Path('src/world/skies.json').write_text(json.dumps(lights, separators=(',', ':')) + '\n', encoding='utf8', newline='\n')
    print(strip.shape, Path('public/world/skies.webp').stat().st_size)

main()
