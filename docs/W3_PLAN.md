# W3: Linden, the north side
Written 2027-01-01. Status: approved by the user on 2027-01-01, with all downloads. W3a (0.40.0), W3b (0.41.0), W3c (0.42.0) and W3d (0.43.0) are built. Whether Linden is the standard is for the user to say.
Part of `WORLD_PLAN.md`. The sketch to scale is `w3-linden.svg`.

## In short
The barrier across the avenue opens. Behind it lie 72 metres of avenue, two side streets, a small park, a supermarket, a workshop with a yard and a house with two flats. With the courtyard it makes a loop, so the player no longer walks the same street back.

## Smaller than the world plan said
`WORLD_PLAN.md` names about 400 by 400 metres for W3. This plan builds about 80 by 75 metres, by hand. Everything in W2 took three parts for 67 metres of street, so 400 by 400 metres by hand would take very long or become empty. The rest of Linden follows after W5, with the tools for growth, and with W3 as its standard.

## Ways in
| Way | How | When |
|---|---|---|
| Back gate of the courtyard | New gate with a chain. Bolt cutters or crowbar, loud | As soon as the player can reach the courtyard |
| Avenue barrier | Given up like the one in the west, a gap stands open | From day 7 |

So the bolt cutters are worth more, and nobody is locked out without them. The barriers at the far ends stay closed and say why.

## What is there
| Place | Content | Can be entered |
|---|---|---|
| **Supermarket**, 15 x 15 m and a store of 10 x 11 m | Aisles, tills, trolleys, cold counters, a store with a loading ramp. Two ways in: the front, and the ramp behind. Mostly emptied: the most food in Linden so far, but fresh food rots after the power cut | Yes |
| **Workshop**, 12 x 12 m, with a yard of 12 x 14 m | Two roller doors, a car on a lift, a working workbench, tools, metal, tyres. The yard has a wall and one gate. Padlocked | Yes |
| **House by the park** | Staircase, two flats with their own stories. One open, one to force. The other doors are honestly locked | Staircase and two flats |
| **Park**, 13 x 41 m | Grass and leaves, trees, benches, a picnic table, a path. Goes from the courtyard to the second side street | Yes |
| **Avenue and side streets** | Real house fronts, cars to search, luggage, lamps, a bus that stands across the road | Yes |

- Three to five people live there. Some look for food in the supermarket, and several people close together in one room is a real risk of infection.
- The workshop becomes a home later, in "Base, part 1". In W3 it can be searched and its workbench used, and nothing pretends to be more.
- Loot follows difficulty, is finite, and a test compares the food with what Linden gave before.
- Old saves get the new places as they are on their day.
- The avenue keeps the houses that are seen from the flat today, in the same places and heights.

## Four parts, each tested and published, then a stop
| Part | Build | Done when |
|---|---|---|
| **W3a. Avenue and park** | Both ways in, avenue, side streets, all fronts, park, cars, people's paths | The whole loop walks without a seam, and every view is within the budget |
| **W3b. Supermarket** | Sales room, store, ramp, loot, people inside | Usable by day and in the dark, everything taken stays taken |
| **W3c. Workshop** | Hall, yard, roller doors, tools, workbench | Every way in works, and the workbench there makes what the one at home makes |
| **W3d. House by the park** | Staircase, two flats. A whole day on two difficulties | The user calls Linden good enough to be the standard |

## Risks
- **Speed is the largest one.** The longest view today takes 788 of 800 drawing calls and 2.9 of 3 million triangles. The avenue is another long view. So W3a begins with a measurement using plain houses. If it does not fit, far houses and cars become simpler first, and the user is told.
- **Unloading of streets** was so far tested only with a smaller radius. W3 crosses into a new sector at 64 m north, and W3a has to show whether anything really unloads there.
- The game is about 19 MB of world files today. W3 should add 3 to 6 MB, an estimate.
- Only Chrome on this computer is measured.

## Downloads
24 items, about 69 MB, once, on this computer. All from Poly Haven, CC0 (free, no credit needed). Chosen by name, data and size. Each is looked at after the download and left out if it does not fit.

| For | Items | MB |
|---|---|---|
| Park and streets (W3a), models | `painted_wooden_bench` 2.0, `wooden_picnic_table` 4.3, `planter_box_02` 2.5, `fern_02` 1.1, `street_lamp_02` 1.9, `large_iron_gate` 3.1 | 14.9 |
| Park and streets (W3a), surfaces | `leafy_grass` 13.1, `forest_leaves_02` 4.7 | 17.8 |
| Supermarket (W3b) | `industrial_storage_cart` 2.6, `WetFloorSign_01` 0.3, `plastic_crate_01` 3.2, `wooden_crate_01` 2.3 | 8.4 |
| Workshop (W3c) | `tool_cart` 3.2, `metal_tool_chest` 2.4, `metal_toolbox` 2.7, `bench_vice_01` 2.4, `drill_press_01` 4.0, `portable_welding_cart` 2.8, `Barrel_01` 0.7, `barrel_03` 0.6, `combination_wrench` 1.5, `ladder_sectioned_01` 2.6, `hanging_industrial_lamp` 3.2, surface `concrete_floor_worn_001` 2.1 | 28.2 |

Made by code: shopping trolleys, tills, aisles, cold counters, the car lift, the bus, trees. The one shrub tried in W2 came without transparency, so the fern may fail too. Then the park gets grass and leaves only.

## Not in W3
Map and journal (W4), living in the workshop, locks and boards, thieves (base part 1), generator and fuel (base part 2), fights, driving.

## Decisions for the user
The plan uses the suggestion unless the user says otherwise.

| Question | Suggestion |
|---|---|
| A smaller Linden first, by hand? | Yes. Quality before size |
| Can the back gate be opened before day 7? | Yes, for whoever got through the west barrier |
| Is there still food in the supermarket? | Yes, but most shelves are empty. Little on Still Alive |
| Base part 1 directly after W3, before the map? | No. Map first, as planned |

## What W3a found
Measured alone in Chrome on this computer (RTX 4060, 1600 x 900, day 5, noon). The budget is 800 drawing calls and 3 million triangles.

| View | Calls | Triangles | Pictures a second |
|---|---|---|---|
| Avenue from its barrier | 377 | 1.4 M | 113 |
| Avenue from its far end | 656 | 2.3 M | 74 |
| First side street from its end | 603 | 2.1 M | 92 |
| Second side street from its end | 545 | 2.0 M | 117 |
| Park from the back | 535 | 1.6 M | 114 |
| First street, up the avenue | 774 | 2.8 M | 85 |
| Courtyard | 795 | 2.8 M | 85 |
| **Bus stop in the west** | **818** | **3.2 M** | 80 |
| **Flat, looking down** | 718 | **3.2 M** | 77 |

- **Two old views are slightly over the budget**, the last two. Both stay above 75 pictures a second here. W3b has to win that back before it adds anything.
- **Nothing unloads yet.** A street is given back only when it is more than 190 metres away, and Linden is smaller than that. Unloading is still tested only with a smaller radius.
- Food in the new streets, on average over three games: 2190 kcal on Story, 1655 on Survivor, 1227 on Harsh, 1020 on Still Alive. The market held 7570, 5418, 4318 and 3265.
- The new pictures and shapes add 2.7 MB.
- Left out: the fern and the frame of the iron gate, which did not fit. The gate hangs on the wall instead.
- The downloads for W3b and W3c are on this computer and not in the game yet.

## What W3b found
Measured the same way. The pictures a second swing between 19 and 88 from one run to the next on this computer, with the old version as well, so only calls and triangles are compared.

| View | Calls | Triangles |
|---|---|---|
| Bus stop in the west (before: 821) | 569 | 2.3 M |
| Flat, looking down (before: 720 and 3.2 M) | 639 | 2.8 M |
| Supermarket from the avenue | 414 | 1.1 M |
| Sales room from the door | 240 | 0.4 M |
| Sales room from the back | 539 | 1.2 M |
| Ramp | 396 | 0.9 M |
| Store, door shut | 66 | 0.2 M |
| Store, door open | 341 | 0.8 M |
| Avenue from its far end | 608 | 2.1 M |

- **Both old views are inside the budget again**: the front rooms of the market and the pharmacy are not drawn from where nobody can see into them.
- Food, all portions counted, on average over three games: 21,400 kcal on Story, 14,250 on Survivor, 11,230 on Harsh, 9,300 on Still Alive. The market holds 18,830, 13,520, 10,790 and 8,270 counted the same way.
- While the view changes from one place to another, single pictures take up to 840 calls and 3.4 million triangles. The table shows the steady values.
- Left out: the plastic crate, which did not fit.

## What W3c found
Measured the same way, alone.

| View | Calls | Triangles |
|---|---|---|
| Workshop, doors shut | 160 | 0.4 M |
| Workshop from the bench, doors open | 485 | 1.3 M |
| Workshop from the street, roller door open | 407 | 1.1 M |
| Yard, toward the door of the workshop | 653 | 2.2 M |
| Yard from its back corner | 737 | 2.3 M |
| Gate from the street | 236 | 0.9 M |

- All views stand inside the budget. While turning around in the yard, single pictures reach 3.03 million triangles, just over it. The slowest view ran at 89 pictures a second.
- Everything from the list of downloads for the workshop is in use now.
- The second roller door and the boarded door stay shut, and say why. The car on the lift cannot be let down.
- Living in the workshop comes with "Base, part 1", as planned.

## What W3d found
Measured the same way, alone.

| View | Calls | Triangles |
|---|---|---|
| Flat 11, toward park and avenue | 714 | 2.4 M |
| Flat 11, toward the darkroom | 233 | 0.8 M |
| Flat 22, toward the south window | 595 | 2.2 M |
| Flat 22, kitchen and bedroom | 413 | 1.8 M |
| Landing on the first floor | 652 | 2.3 M |
| Square, toward the house | 505 | 1.6 M |

- All views stand inside the budget. In single pictures, when the shadows are drawn again, it goes up to 993 calls and 3.6 million triangles. The slowest view ran at 71 pictures a second.
- No downloads: everything is built from what the game had, or modelled in code.
- The offices, the café and the photo shop stay shut.
