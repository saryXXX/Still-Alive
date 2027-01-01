# W2: the next block
Written 2026-12-30. Status: approved by the user on 2026-12-30. W2a (0.37.0), W2b (0.38.0) and W2c (0.39.0) are built.
Part of `WORLD_PLAN.md`. The sketch to scale is `w2-block.svg`.

## In short
The barrier at the west end of the street opens. Behind it lie 67 metres of new street with five houses, two flats that can be searched, a launderette and a courtyard. It is the way to the coast, and the first place that loads while walking.

## Why west
- The street of today is part of the road to the coast. Whoever wants to reach Nadia begins here.
- The houses already stand there as a painted backdrop. The real ones take the same places and heights, so the view from the flat stays true.
- The border of two sectors lies at x = -64, in the middle of the block. So the seam is tested where the player walks.

## Getting past the barrier
| Way | How | When |
|---|---|---|
| Cut the wire | New tool: bolt cutters. One pair lies in the caretaker's room on every difficulty. Cutting takes about 20 seconds by hand, animated, and is loud | Only at night, 22:00 to 05:00. The sign there already says that the checkpoint has no staff at night |
| Wait | From day 7 the checkpoint is given up. A gap stands open and a new note says why | Day or night |

By day, before day 7, the game says plainly why it does not work yet. No soldiers walk around in W2, they would need fighting or hiding, which does not exist. The hole stays open and is saved. The barriers in the east and north stay closed.

## What is there
| Place | Content | Can be entered |
|---|---|---|
| **No. 17**, brick, beside our house | Staircase with three floors. Flat 1A: a family that packed in a hurry. Flat 2B: an old person who stayed long, locked, opens with the crowbar. The other doors are honestly locked | Staircase and two flats |
| **No. 15**, the old works building | Launderette on the ground floor: machines, benches, a counter, a back room. Soap, cloth, coins without use, a note | Launderette |
| **No. 13**, concrete | Closed, with a boarded entrance | No |
| **North side**, two houses | Closed shop fronts with shutters, lit windows until the power ends | No |
| **Courtyard** in the 15 m gap on the north side | Bins, a tree, washing lines, a shed with boards, nails and tools behind a padlock | Yes |
| **Street** | Four cars and a van, luggage, lamps, trees in autumn, a second barrier at the far end | Yes |

- Both flats have living room, kitchen, bath and bedroom, with windows where the front shows them. They differ in furniture, wallpaper and what happened there.
- Two or three more people live and walk there. They ask, take things and fall ill like those of today.
- Loot follows the difficulty and is finite, as today. The new places add food to the city, less than the market held.
- Rain, cold, the power cut, light, sounds and footsteps work there as in the street of today.

## How it is built
- **Shapes are made before publishing.** The houses are the same in every game, so they become a file that loads in a second thread. The seed decides only what is inside.
- **Rooms load by themselves** at about 40 m and leave again. Houses and street load by sector.
- **Walls and furniture are grouped for the physics**, also in the street of today. W1 showed that single ones cause jerks.
- **People get paths for each sector** instead of one grid.
- Old saves get the new block as it is on their day: after day 7 the barrier is open, and others have already taken part of the loot.

**One thing to know:** the block is too close to home for its street to ever unload while playing. Rooms do unload. Unloading of whole sectors is tested with a smaller radius, and by real play only from W3 or W6 on.

## Three parts, each tested and published, then a stop
| Part | Build | Done when |
|---|---|---|
| **W2a. Through the barrier** | Bolt cutters, both ways through, the street, five houses from outside, cars, people's paths, loading | Walking from the flat to the far end shows no seam and no hole. Pictures over 25 ms are no more frequent than while standing still. The old street looks as before |
| **W2b. No. 17** | Staircase, two flats, forcing the door, rooms that load | Everything taken stays taken after leaving, saving and loading. Windows inside and outside agree |
| **W2c. Launderette and courtyard** | Both places, the shed, loot, notes, the new people | A whole day played there on two difficulties, and all budgets measured |

Budgets on Beautiful on the RTX 4060: at least 60 pictures a second, at most 3 million triangles and 800 drawing calls. The street of today uses about 2 million and 388. That leaves little room for triangles, so distant houses must become simpler. **This is the largest risk of W2.** If it does not fit, the furniture behind windows and the cars further away get simpler first, and the user is told.

## Downloads
16 items, about 83 MB, once, on this computer. All from Poly Haven, CC0 (free, no credit needed). Packed, they should add about 3 to 5 MB to the game, an estimate. Chosen by name, data and size; each is looked at after the download and left out if it does not fit.

| For | Items | MB |
|---|---|---|
| Flats, furniture | `sofa_02` 1.3, `ArmChair_01` 2.8, `dining_chair_02` 1.9, `round_wooden_table_01` 1.3, `Television_01` 1.6, `vintage_cabinet_01` 5.0, `drawer_cabinet` 2.1, `ClassicNightstand_01` 1.4 | 17.4 |
| Flats, surfaces | `herringbone_parquet` 7.9, `old_wooden_floor_01` 8.8, `decrepit_wallpaper` 8.1 | 24.8 |
| Fronts and courtyard | `brick_wall_04` 11.3, `blue_plaster_weathered` 7.2, `cobblestone_04` 10.3, `modular_chainlink_fence` 7.3, `shrub_02` 4.8 | 40.9 |

W2a needs only the last row. Made by code, because there is nothing free that fits: trees (the free ones are 46 to 230 MB each), washing machines, bath, kitchen, beds, shutters.

## Not in W2
Supermarket and workshop (W3), map and journal (W4), choosing a new home, sleeping in other flats, thieves (base part 1), fights with soldiers, driving.

## Decisions for the user
The plan uses the suggestion unless the user says otherwise.

| Question | Suggestion |
|---|---|
| Should cutting be possible only at night? | Yes. It gives the night a use and fits the sign |
| When is the checkpoint given up? | Day 7 on every difficulty, one day after the phone network ends |
| Should the bolt cutters always be in the caretaker's room? | Yes, so that nobody is locked in by bad luck |

## What W2a found
- Smooth on the RTX 4060 with mains power, Beautiful: two walks to the far end and back at 125 and 122 pictures a second, with 0 and 5 pictures over 25 ms. Standing still: 141 and 0.
- Looking back from the far end first took 1,556 drawing calls and 4.3 million triangles. Now about 807 and 2.9 million. What is smaller than a few pixels in the street that is seen from the other one is left out, and the staircase is not drawn from further than 45 metres.
- Over both limits for single pictures: when the shadow map of the sun is drawn anew. The version before did that too.
- Physics of the old street stay ungrouped. Measured gain: about 0.1 ms, not worth the change.
- `shrub_02` and the wire of `modular_chainlink_fence` came without transparency. The wire is drawn by code, the shrub is left out.
- W2b and W2c must bring their rooms within the same limits. There is little left for the view along both streets.

## What W2b found
Measured on 2027-01-01 in Chrome on the RTX 4060, Beautiful, 1600 by 900, all doors of No. 17 open. The typical picture, and in brackets the ones in which shadows of people are drawn again.

| View | Drawing calls | Triangles | Pictures a second |
|---|---|---|---|
| Hall of No. 17 | 77 (77) | 0.6 M | 143 |
| Living room of 1A | 489 (710) | 1.9 M (2.9) | 124 |
| At the bay window of 2B | 347 (347) | 1.6 M | 137 |
| Second landing, looking through 2B | 951 (1172) | 2.9 M (3.9) | 70 to 87 |
| Living room of 2B, towards the bay | 850 (1071) | 2.9 M (3.9) | 85 to 92 |
| Far end of the street, looking back | 714 (896) | 2.7 M (3.5) | 87 to 104 |

- A walk from the street through the hall, 1A, the stairs and 2B: 132 pictures a second, none took longer than 28 ms, also when the rooms had just come.
- **Two views are over the limit of 800 calls.** Both are far above 60 pictures a second. W2c must not add to them: its rooms lie on the other side of the street and are hidden unless their door is open.
- The rooms themselves stay in the computer's memory. Only what lies on the graphics card leaves: 197 shapes and 43 pictures.

## What W2c found
Measured on 2027-01-01 like above, all doors open.

| View | Drawing calls | Triangles | Pictures a second |
|---|---|---|---|
| Road before the launderette | 310 (543) | 1.9 M (3.0) | 138 |
| Bus stop, looking back along the street | 788 (978) | 2.9 M (3.9) | 91 |
| Inside the launderette | 242 (242) | 0.9 M (0.9) | 144 |
| Launderette, looking out | 592 (818) | 2.3 M (3.3) | 104 |
| Back room, looking out | 511 (733) | 2.1 M (3.0) | 120 |
| Courtyard, looking south | 757 (975) | 2.7 M (3.6) | 95 |
| Inside the shed, looking out | 638 (856) | 2.5 M (3.4) | 107 |
| Crossing, looking west | 570 (570) | 2.2 M (2.2) | 109 |
| Second landing of No. 17, looking through 2B | 569 (796) | 2.0 M (3.0) | 107 |
| Living room of 2B, towards the bay | 652 (652) | 2.3 M (2.3) | 98 |

- A walk from the road through the launderette, the back room, the gate and the yard into the shed: 135 pictures a second, none took longer than 28 ms.
- The views of No. 17 that were over the limit are within it now. The staircase of the player's house and the market were drawn from places on the same side of the road, where nobody can see into them.
- A builder that had been told not to draw plain shapes, because they come from a file, was never told to draw again. The frame of the gate showed it.
- Six models named a map of shade that was empty. They were almost black since they came into the game.
