"""Shrinks the original textures into public/world/. Run after pack-models.mjs. Needs Pillow and numpy."""
import json, os
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

OUT = 'public/world/'
os.makedirs(OUT, exist_ok=True)

def save(image, name, quality):
    image.save(OUT + name, 'WEBP', quality=quality, method=5)

def prop(t):
    image = Image.open(t['from']).convert('RGB').resize((t['size'],) * 2, Image.LANCZOS)
    save(image, t['to'], 84 if t['kind'] == 'n' else 78)

# name: (source, contrast). With a contrast, only light and dark are kept, so each piece can have its own colour.
SURFACES = {
    'boards': ('laminate_floor_02', None), 'wall': ('painted_plaster_wall', 0.55), 'slate': ('tiled_floor_001', None),
    'cloth': ('rough_linen', 1.2), 'wool': ('poly_wool_herringbone', 1), 'wood': ('dark_wood', 0.42), 'carpet': ('dirty_carpet', 0.6),
}

def surface(item):
    name, (source, contrast) = item
    size = (1024, 1024)
    colour = np.asarray(Image.open(f'assets-source/{source}/Diffuse.jpg').convert('RGB').resize(size, Image.LANCZOS)).astype(float) / 255
    if contrast:
        linear = colour ** 2.2
        light = linear @ [0.2126, 0.7152, 0.0722]
        light = (1 + (light / light.mean() - 1) * contrast) * 0.8
        colour = np.repeat(np.clip(light, 0, 1)[..., None], 3, 2) ** (1 / 2.2)
    save(Image.fromarray((colour * 255).astype('uint8')), f'{name}_c.webp', 82)
    save(Image.open(f'assets-source/{source}/nor_gl.jpg').convert('RGB').resize(size, Image.LANCZOS), f'{name}_n.webp', 86)
    arm = np.asarray(Image.open(f'assets-source/{source}/arm.jpg').convert('RGB').resize(size, Image.LANCZOS))
    print(name, 'roughness', round(arm[..., 1].mean() / 255, 2), 'colour', (colour.reshape(-1, 3).mean(0) * 255).round())
    save(Image.fromarray(arm), f'{name}_r.webp', 78)

todo = {t['to']: t for t in json.load(open('tools/textures.json'))}
with ThreadPoolExecutor(6) as pool:
    list(pool.map(prop, todo.values()))
    list(pool.map(surface, SURFACES.items()))
files = [f for f in os.listdir(OUT)]
print(len(files), 'files', round(sum(os.path.getsize(OUT + f) for f in files) / 1e6, 1), 'MB')
# Building pieces drawn by tools/bake-city.html.
for kind in 'cnm':
    source = f'assets-source/city_{kind}.png'
    if os.path.exists(source):
        Image.open(source).convert('RGB').save(f'{OUT}city_{kind}.webp', 'WEBP', quality=90, lossless=kind == 'm', method=5)
