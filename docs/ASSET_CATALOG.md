# Assets
## Models and surfaces (35 items)
All from Poly Haven (polyhaven.com), license CC0: free for commercial use, no credit required. Checksums verified on 2026-12-26.
Page of an item: `https://polyhaven.com/a/<name>`.

- `all_purpose_cleaner`
- `bleach_bottle`
- `book_encyclopedia_set_01`
- `brass_pan_01`
- `cardboard_box_01`
- `ceramic_vase_02`
- `dark_wood`
- `dirty_carpet`
- `electric_stove`
- `exterior_aircon_unit`
- `hanging_picture_frame_02`
- `laminate_floor_02`
- `long_life_food`
- `modern_arm_chair_01`
- `modern_coffee_table_01`
- `modern_wooden_cabinet`
- `modular_fire_escape`
- `modular_urban_apartments_facade`
- `painted_plaster_wall`
- `plastic_bottle_gallon`
- `plunger`
- `poly_wool_herringbone`
- `potted_plant_02`
- `potted_plant_04`
- `rough_linen`
- `rubber_boots`
- `side_table_01`
- `standing_picture_frame_01`
- `tiled_floor_001`
- `trashbag`
- `vintage_microwave`
- `vintage_suitcase`
- `wicker_basket_02`
- `wooden_cutting_board`
- `wooden_table_02`

**Originals:** `assets-source/` (160 MB, not in Git). Needed only to pack again.
**In the game:** `public/world/` (10 MB) and `src/world/apartment/models.json`.

Packing, only after changing an original:
1. `node tools/pack-models.mjs` simplifies the shapes.
2. Open `/tools/bake-city.html` on the dev server. It draws the building wall pieces and posts three PNG files to port 5199. Nothing listens there by default: save them as `assets-source/city_c.png`, `city_n.png`, `city_m.png`.
3. `python tools/pack-textures.py` writes the small WebP pictures.

Everything else (walls, bed, sofa, fridge, cupboards, clothes, curtains, city layout, wall pictures) is made by code. No fonts or sounds.

## Packages
| Package | License | Use |
|---|---|---|
| three | MIT | Rendering |
| @dimforge/rapier3d-compat | Apache-2.0 | Physics |
| vite, vitest | MIT | Development and tests only |
| typescript | Apache-2.0 | Development only |
| @types/three | MIT | Development only |

## Logo
Concept images supplied by the user (`brand/source/`). `tools/build-logo.py` makes every file in `brand/` and the logo, icons and link preview in `public/` from them.
Each version in `brand/` has: full logo, full logo and emblem on transparent, square icon, one colour.
