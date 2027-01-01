# Assets
## The north side of Linden (24 items)
From Poly Haven (polyhaven.com), license CC0. Downloaded on 2027-01-01 (about 69 MB) with the user's approval.

- In the game since 0.40.0: `painted_wooden_bench`, `wooden_picnic_table`, `planter_box_02`, `street_lamp_02`, the two leaves of `large_iron_gate`, `leafy_grass`, `forest_leaves_02`.
- In the game since 0.41.0: `industrial_storage_cart`, `WetFloorSign_01`, `wooden_crate_01`.
- Left out: `fern_02`, `plastic_crate_01`, and the frame of `large_iron_gate`.
- In the game since 0.42.0, in the workshop: the other 12, listed in `W3_PLAN.md`.

## The next block (16 items)
From Poly Haven (polyhaven.com), license CC0. Downloaded on 2026-12-30 (about 83 MB) with the user's approval.

- In the game since 0.37.0: `brick_wall_04`, `blue_plaster_weathered`, `cobblestone_04`, and the posts of `modular_chainlink_fence`. Its wire came without transparency and is drawn by code.
- Left out: `shrub_02`, whose leaves came without transparency.
- In the game since 0.38.0, in house No. 17: `sofa_02`, `ArmChair_01`, `dining_chair_02`, `round_wooden_table_01`, `Television_01`, `vintage_cabinet_01`, `drawer_cabinet`, `ClassicNightstand_01`, `herringbone_parquet`, `old_wooden_floor_01`, `decrepit_wallpaper`.

## Skies (8 items)
From Poly Haven (polyhaven.com), license CC0. Downloaded as 4k HDR on 2026-12-27 (146 MB), checksums verified, with the user's approval. `tools/pack-skies.py` packs them into `public/world/skies.webp` (0.24 MB) and `src/world/skies.json`. The originals are not in the repository.
Each name ends in `_puresky`: `kloofendal_43d_clear`, `kloofendal_48d_partly_cloudy`, `kloofendal_overcast`, `mud_road`, `qwantani_sunrise`, `belfast_sunset`, `qwantani_dusk_2`, `qwantani_night`.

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

### City district (21 items, downloaded on 2026-12-26 with approval)
Same source and licence (CC0).

- `asphalt_02`
- `brick_wall_006`
- `CashRegister_01`
- `concrete_pavement`
- `concrete_road_barrier`
- `covered_car`
- `fire_hydrant`
- `medical_box`
- `metal_trash_can`
- `old_tyre`
- `painted_concrete`
- `plastic_crate_02`
- `rollershutter_door`
- `rollershutter_window_01`
- `steel_frame_shelves_01`
- `street_lamp_01`
- `terrazzo_tiles`
- `utility_box_01`
- `water_manhole_cover`
- `wheelchair_01`
- `worn_metal_rack`

Packed into `public/world/district.mesh` and pictures beside it. The cars that are not covered, doors, signs, counters and coolers are made by code.

**Originals:** `assets-source/` (212 MB, not in Git). Needed only to pack again.
**In the game:** `public/world/` (10 MB) and `src/world/apartment/models.json`.

Packing, only after changing an original:
1. `node tools/pack-models.mjs` simplifies the shapes.
2. Open `/tools/bake-city.html` on the dev server. It draws the building wall pieces and posts three PNG files to port 5199. Nothing listens there by default: save them as `assets-source/city_c.png`, `city_n.png`, `city_m.png`.
3. `python tools/pack-textures.py` writes the small WebP pictures.

Everything else (walls, bed, sofa, fridge, cupboards, clothes, curtains, city layout, wall pictures) is made by code. No fonts or sounds.

## Cars (7 items, downloaded on 2026-12-27 with approval)
**OpenX Assets**, release 20261015, https://github.com/vevalabs/openx-assets: `generic_sedan_1990`, `_1995`, `_1998`, `generic_hatchback_2007`, `_2011`, `generic_van_1992`, `generic_wagon_1980`. Licence MPL-2.0 and CC-BY-4.0: (c) 2026 Dogan Ulus, (c) 2020-2025 Daniel Zhabotinsky (https://sketchfab.com/DanielZhabotinsky). **Both must be named**: in the credits of the title menu and in `public/world/cars.LICENSE.txt`. Changed by `tools/pack-cars.mjs`: simplified, letters on the plates removed, own paint and dirt.

## People and movement (8 people, 29 movements, downloaded on 2026-12-27 with approval)
**Microsoft Rocketbox**, https://github.com/microsoft/Microsoft-Rocketbox, MIT, Copyright (c) 2020 Microsoft: Female_Adult_04, 07, 09, 14, Male_Adult_03, 05, 07, 12. 26 of the movements are in the game. Licence text in `public/world/people.LICENSE.txt`. Changed by `tools/pack-people.mjs` and `.py`: 25 joints instead of 80, smaller pictures, a simpler shape for far away, masks added, sitting on the ground derived from sitting on a chair.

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

## Hand
`public/world/hand.mesh` is made by `tools/pack-hand.mjs` from `tools/hand/right.glb`: the right hand of `generic-hand` in **@webxr-input-profiles/assets 1.0.19** (MIT licence, Copyright (c) 2019 Amazon, https://github.com/immersive-web/webxr-input-profiles). Changed: smoothed, forearm added, skin drawn by code. The left hand is its mirror image. The licence text is in `tools/hand/LICENSE.md` and ships as `world/hand.LICENSE.txt`.

## Sound
Sounds are generated by `src/audio/synth.ts`, except footsteps.

Footsteps: `public/sound/steps.sound`, cut by `tools/cut-steps.py`. Wood and tiles from **Red Library: Footsteps 1** (recordings R10-14 and R10-05, USC Cinema and Sunset Editorial collection, CC0, https://archive.org/details/Red_Library_Footsteps_1), with the tape hiss removed. Carpet from **Impact Sounds** by Kenney (CC0, https://kenney.nl/assets/impact-sounds), with the low part of the wood steps below it. The originals are not in the project.

The news, the broadcast before a new run, Nadia's call and the people in the street (`street-m-*`, `street-f-*`, voices `am_michael` and `af_bella`) in `public/voice/` are recorded by `tools/record-voices.py` on this computer with **Kokoro-82M** (Apache-2.0, https://huggingface.co/hexgrad/Kokoro-82M), voices `am_michael`, `af_heart` and `af_bella` (reporter). The model is not part of the game. Pronunciation: espeak-ng through piper-tts, used only as a tool.

## Menus
The lamp, the paper and the icons are modelled or drawn in code. The wood and wall use the textures listed above. No new files.
