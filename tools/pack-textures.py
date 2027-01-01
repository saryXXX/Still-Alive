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
    # Roughness changes slowly, so half the size looks the same.
    size = t['size'] // 2 if t['kind'] == 'r' else t['size']
    image = Image.open(t['from']).convert('RGB').resize((size,) * 2, Image.LANCZOS)
    save(image, t['to'], 84 if t['kind'] == 'n' else 78)

# name: (source, contrast). With a contrast, only light and dark are kept, so each piece can have its own colour.
SURFACES = {
    'boards': ('laminate_floor_02', None), 'wall': ('painted_plaster_wall', 0.55), 'slate': ('tiled_floor_001', None),
    'cloth': ('rough_linen', 1.2), 'wool': ('poly_wool_herringbone', 1), 'wood': ('dark_wood', 0.42), 'carpet': ('dirty_carpet', 0.6),
    # Outside the flat.
    'asphalt': ('asphalt_02', None), 'pavement': ('concrete_pavement', None), 'terrazzo': ('terrazzo_tiles', 1), 'brick': ('brick_wall_006', 0.8), 'concrete': ('painted_concrete', 0.7),
    # The street behind the west barrier.
    'oldBrick': ('brick_wall_04', 1), 'plaster': ('blue_plaster_weathered', 1.5), 'cobbles': ('cobblestone_04', None),
    # The park behind the north barrier.
    'grass': ('leafy_grass', None), 'leaves': ('forest_leaves_02', None),
    # The flats in number 17.
    'parquet': ('herringbone_parquet', None), 'oldBoards': ('old_wooden_floor_01', None), 'wallpaper': ('decrepit_wallpaper', 1),
    # The workshop.
    'workFloor': ('concrete_floor_worn_001', None),
}

# These repeat every 30 to 60 cm, so 512 pixels are already finer than the screen.
SMALL = ('cloth', 'wool', 'carpet')

def original(source, kind):
    # Some surfaces come as three pictures, others as a small model with its textures.
    plain = f'assets-source/{source}/{kind}.jpg'
    if os.path.exists(plain):
        return Image.open(plain).convert('RGB')
    folder = f'assets-source/{source}/textures/'
    tag = {'Diffuse': '_diff_', 'nor_gl': '_nor_gl_', 'arm': ('_arm_', '_rough_')}[kind]
    return Image.open(folder + next(f for f in sorted(os.listdir(folder)) if any(t in f for t in ((tag,) if isinstance(tag, str) else tag)))).convert('RGB')

def surface(item):
    name, (source, contrast) = item
    side = 512 if name in SMALL else 1024
    size = (side, side)
    colour = np.asarray(original(source, 'Diffuse').resize(size, Image.LANCZOS)).astype(float) / 255
    if contrast:
        linear = colour ** 2.2
        light = linear @ [0.2126, 0.7152, 0.0722]
        light = (1 + (light / light.mean() - 1) * contrast) * 0.8
        colour = np.repeat(np.clip(light, 0, 1)[..., None], 3, 2) ** (1 / 2.2)
    save(Image.fromarray((colour * 255).astype('uint8')), f'{name}_c.webp', 82)
    save(original(source, 'nor_gl').resize(size, Image.LANCZOS), f'{name}_n.webp', 86)
    arm = np.asarray(original(source, 'arm').resize((512, 512), Image.LANCZOS))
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
