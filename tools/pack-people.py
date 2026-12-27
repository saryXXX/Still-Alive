"""Makes one small picture for each person: body on the left, head on the right, hair apart. Run after tools/pack-people.mjs."""
import os, glob, re
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

WHO = dict(re.findall(r"(\w\d): '(\w+)'", open('tools/pack-people.mjs', encoding='utf8').read().split('PEOPLE = {')[1].split('}')[0]))
OUT = 'public/world/people_'

def person(item):
    id, name = item
    find = lambda kind: Image.open(glob.glob(f'assets-source/people/{name}/*_{kind}.tga')[0])
    for kind, side, quality in (('color', 1024, 80), ('normal', 512, 84)):
        both = Image.new('RGB', (side * 2, side))
        for i, part in enumerate(('body', 'head')):
            both.paste(find(f'{part}_{kind}').convert('RGB').resize((side, side), Image.LANCZOS), (i * side, 0))
        both.save(f'{OUT}{id}_{kind[0]}.webp', 'WEBP', quality=quality, method=6)
    # Short hair needs no picture of its own.
    if not glob.glob(f'assets-source/people/{name}/*_opacity_color.tga'):
        return id, 'no hair apart'
    find('opacity_color').convert('RGBA').resize((512, 512), Image.LANCZOS).save(f'{OUT}{id}_h.webp', 'WEBP', quality=80, method=6)
    return id, [os.path.getsize(f'{OUT}{id}_{k}.webp') // 1000 for k in 'cnh']

with ThreadPoolExecutor(4) as pool:
    for one in pool.map(person, [(i, n) for i, n in WHO.items() if os.path.isdir(f'assets-source/people/{n}')]):
        print(*one)
