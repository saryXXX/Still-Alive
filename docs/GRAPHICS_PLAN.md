# Graphics plan
Written 2026-12-27. The user chose these 29 techniques. "Now" is the state of 0.17.0. The order of the phases is PROPOSED.

| Technique | Now | Where it goes | Phase |
|---|---|---|---|
| Geometry instancing | In the game. Far copies are simpler, hidden ones are left out | City walls, repeated furniture | - |
| PBR textures | In the game | Colour, relief and roughness from photographs | - |
| PBR materials | In the game | Everything except the far city | - |
| Wet shaders, rain particles | In the game | Puddles, rings of drops, rain, snow | - |
| Instanced particles | In the game: rain, snow, leaves, paper, dust, steam | Rain and snow. Later sparks, dust, leaves in the air | G4 |
| Aerial perspective | In the game | Far houses fade into haze | - |
| Procedural modelling | In the game | City, shops, much furniture | - |
| Fresnel reflection | In the game | Part of the materials; wet road | - |
| Shadow maps | In the game: flat, street, houses; people on Beautiful | Sun and moon shadows in the street | G2 |
| HDRI lighting | In the game outside. Rooms keep their own light | Street and rooms | G2 |
| Golden hour lighting | In the game | Low sun with long shadows | G2 |
| Global illumination | In the game indoors: worked out once for every window and lamp, added up live. Outside by formula | Rooms, stairs and shops | G2 |
| Ambient occlusion | In the game on Balanced and Beautiful | Everywhere, computed from the picture | G2 |
| Colour grade | Partly: hour and weather. Illness is missing | Own mood for weather, night, illness | G2 |
| Photogrammetry | Partly: photographed surfaces and some models | Scanned rubble, bricks, tyres, bark | G3 |
| High-poly models | Partly: simplified for size | Things close to the eyes; simpler versions far away | G3 |
| Surface imperfections | Partly: city walls | Fingerprints, dust, stains, scratches | G3 |
| Volumetric fog | In the game | Fog with depth, thicker near the ground | G4 |
| HDRI sky | In the game | Several real skies, blended by hour and weather | G2 |
| Edge wear | Missing | Doors, shelves, cars, metal | G3 |
| Skid decals | Missing | Road at the abandoned cars and the barrier | G3 |
| Subsurface scattering | Missing | Skin, leaves, candle wax, curtains | G3 |
| Instanced foliage | Missing | Weeds in cracks, ivy, street trees, by season | G3 |
| Wind animation | In the game: tape, cables, leaves, paper, smoke. Plants come with G3 | Plants, curtains, wires, paper; follows the real wind | G3 |
| Ridged noise ("rigged noise" in the list) | Missing | Shape of far hills behind the city | G3 |
| Hydraulic erosion | Missing | Valleys in the same hills. Computed once, not while playing | G3 |
| Volumetric lights | In the game outside: sun and street lamps. Torch comes with the torch | Beams through windows, street lamps, torch | G4 |
| Volumetric smoke | In the game: fires in the city, steam | Fires in the city; later cooking and the generator | G4 |
| Motion blur | In the game, with a switch | Light, can be switched off; off with reduced motion | G4 |

## Phases
| Phase | Build | Done when |
|---|---|---|
| **G1 Speed and quality levels** (built in 0.15.0; RTX 4060 measured in 0.19.1: 144 a second, the most its screen shows) | Three levels (low, medium, high), chosen by measuring and changeable by the player. Shows which graphics chip is used. Faster drawing | Low is faster than 0.14.0 on the Intel chip; the RTX 4060 is measured |
| **G2 Light and sky** (built in 0.15.0, 0.16.0 and 0.19.0, except the mood for illness) | See table | The same views before and after, at dawn, noon, evening, night, in rain and snow |
| **G3 Surfaces and nature** | See table | As above, and the first download stays small enough for a quick start |
| **G4 Air and motion** (built in 0.17.0) | See table | As above, also with reduced motion |

## Rules
- Target: 60 pictures a second on the RTX 4060 at high. The Intel chip gets low: it already needs 20 to 25 ms, so it cannot carry all of this.
- Fog, darkness and smoke must hide the same things on every level, or low would be easier.
- Weather, light and seasons keep following the simulation. A photographed sky must never contradict the weather.
- Free CC0 models, skies and textures only. The user sees the list and sizes before any download.
- Nothing is added only to tick a box: a technique that makes a view worse is left out, and the user is told.
