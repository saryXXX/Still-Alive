# World plan
Written 2026-12-30. Status: approved by the user on 2026-12-30. W1 is built, see "What W1 found". W2 is built, see `W2_PLAN.md`. Everything after it waits for the user's word.

Source: the user's brief "Open world map architecture" of 2026-12-30, and the wish that reaching the family is a goal and not a storyline. The map to scale is `world-map.svg`.

## The idea in five lines
1. One connected place, about 4.9 by 3 km. No separate levels.
2. The geography is drawn by hand and the same in every game: regions, roads, river, railway, neighbourhoods, important buildings.
3. The seed of a game decides the rest: which flats are open, loot, wrecks, barricades, gardens, small things between the villages.
4. Sectors are an invisible tool for loading and saving. The player never sees one.
5. Linden, the neighbourhood around the flat, comes first and sets the quality for everything after it.

## What the game is today
Read in the code and measured on 2026-12-30 (RTX 4060, Chrome, window of 1582 x 804).

| Today | Measured or read | What it means |
|---|---|---|
| Speed in the street | About 140 to 144 pictures a second, the most of the screen. First readings of 52 to 58 came while the graphics chip was saving power | There is room for more, but not without limits |
| Drawn in one picture of the street | 388 drawing calls, 1.98 million triangles | One street already uses much. Distant places must be far simpler |
| Building a place | Street 105 to 116 ms, market 74 to 91, stairs 72 to 90, pharmacy 39 to 45 | A picture may take 16 ms. Building as today would freeze the game at every sector. **This is the biggest risk** |
| Solid parts for collisions | 2,234 for the flat, house, street and two shops | They must be added and removed by sector |
| Files to download | 18 MB | New regions must load when they are needed, not at the start |
| Places | Five fixed names (stairs, street, grocery, pharmacy, teo) used in 24 files, among them light, sound, people, rain and loot | Must become data before a sixth place is added |
| Paths of people | One grid over the one street | Needs a grid for each sector |
| Saves | Positions further than 1,000 m count as damaged | Has to grow. Old saves must keep working |
| The city behind the barriers | A painted backdrop of simple houses | Good as the far view. Real houses replace it piece by piece, at the same places |

## Geography
The flat is the middle: 0, 0. West is towards the sea, north towards the reservoir. This fits what the game already tells: the Ring Road North on the news, a father at the coast, a farm north past the reservoir, a hospital seen from Nadia's windows.

| Region | Character | Neighbourhoods and places |
|---|---|---|
| **City** | Dense, much loot, much illness | **Linden (home)**, Old Town, Kestrel Square (offices, government), Medical Quarter, Market Cross, Station Quarter |
| **Industry** | Tools, parts, fuel, large halls | Foundry Row, Rail Yard |
| **Suburbs** | Houses with gardens, good early bases | Orchard Rise, Westbrook, Ring Road Park |
| **Countryside** | Food, wells, space to build | Millbridge (at the only road bridge), Ashfield, single farms |
| **Wilderness** | Wood, fish, game, few people | Reservoir, ranger cabin, the farm of Teo's brother |
| **Quarantine** | Danger, medicine, the truth about the outbreak | The camp and its checkpoints |
| **Coast** (added by me) | The family, fishing, a small hospital | Cliff Road with Nadia's house, Harbour |

These are 15 neighbourhoods: 6 in the city, 2 in industry, 3 in the suburbs, 2 villages and 2 at the coast.

**Distances:** the flat to Nadia is about 3 km, 26 to 30 minutes at walking speed. A game day lasts 60 minutes, so it takes most of the daylight without any stop. With a full backpack, weather and searching, most people will need a night on the way.

**Connections:** the main road runs from the industry through Linden and the suburbs over the bridge at Millbridge to the coast. The ring road goes around the city. The railway is a second way west with its own bridge, longer but quieter. Roads are planned wide enough for cars and buses from the start, although vehicles come later.

**Compressed, and why:** a real city would be ten times as large. Kilometres of the same houses are what the brief warns about.

## How it is organised
World, region, district, neighbourhood, sector, location. Only the city and the industry have districts between region and neighbourhood; elsewhere a district is the same as its region, so that no empty level is invented.

| Level | Holds | Example of an ID |
|---|---|---|
| Region | Character, people before and now, illness, clans, loot profile | `city` |
| District | Style of building, height, businesses | `city.north` |
| Neighbourhood | Street plan, named places, quality list | `city.linden` |
| Sector | Its square, what stands in it, connections at its edges, seed, changes | `s:12:-3` |
| Location | One building or place, with rooms and containers | `city.linden.pharmacy` |

- Sector size starts at 128 m and is one number that can be changed. The first test compares 64, 96 and 128 m.
- Roads, rivers and terrain belong to the world and not to a sector. A sector only cuts out its piece, so edges fit by construction. A test walks along every edge.
- Large buildings belong to one sector, even when they reach into the next.
- Data, creation, simulation and drawing are separate folders. The first three run without graphics, so tests can check them.

## Loading without a pause
| Distance (first guess, to be measured) | What is there |
|---|---|
| Same and next sectors, to about 150 m | Everything: collisions, things, people, sounds. Rooms only when a door or window lets one see in |
| To about 500 m | Simple houses, roads, trees, large vehicles |
| Further | Outlines of houses, hills, the skyline. This is the backdrop of today, made from the same map |

- Shapes are prepared before the game is published, or worked out in a second thread of the browser. The game then only places them, in small steps of a few milliseconds in each picture.
- Loading begins early, in the direction of travel. Going back a few steps does not load again.
- If something is late on a slow computer, the far version stays a little longer. Never a hole, never a fall through the ground.
- What is far away is removed from memory. Its state is kept.

## The same world again
- The seed of a game and the number of the sector give the seed of the sector. Every thing gets a lasting ID.
- Loading a sector means: create it as at the beginning, then apply the saved changes. Only changes are stored, so saves stay small.
- **A trap the brief does not name:** when an update changes the rules of creation, old games would get another world. So each save remembers the version of the rules, and nothing the player owns may vanish: if its container no longer exists, the things lie on the ground there.
- The loot rule of today stays: finite, slowly taken by others, never at home and never where the player is.

## Buildings
- Shops, the workshop and important places are built by hand.
- Houses and flats come from room templates: living room, kitchen, bath, bedrooms, with furniture that has a reason to be there. The front, windows and doors come from the same plan as the rooms, so inside and outside agree.
- Not every flat opens. A locked door looks and says so honestly, and many can be forced open with the tools that already exist.
- Rooms load with the building, not as another scene.

## The family: a goal, not a story
- A journal holds goals next to each other: reach Nadia, find a safe place, prepare for winter, find out what happened. The player may follow all, some or none.
- The answer on the phone is a wish, not a lock. Whoever stays can go later, and the other way round.
- Life at the coast goes on by its own clock. What is found there depends on the day of arrival, what is brought and the difficulty.
- Arriving begins something: the house can be a base with people in it. Never arriving ends nothing. News may come by letter or radio.
- The phone network still ends on day 6.

## Steps
Every step is built, tested, published and then stops for the user, as before. The base phases of milestone 2 are woven in, because they need places.

| Step | Build | Done when |
|---|---|---|
| **W1. Foundation** (phase 1 of the brief) | World data, IDs, seeds, sectors. The five places of today move into it. A loading test with grey boxes | The game looks and plays exactly as before, old saves load, and walking 1 km over grey sectors causes no picture longer than 25 ms on the RTX 4060 |
| **W2. The next block** (2 and 3) | A way past the barrier. The first new block with real houses, loaded while walking | Block and street join without a seam. Taken things stay taken after leaving and reloading |
| **W3. Linden complete** (2) | Supermarket, workshop with a yard, park, houses with flats, side streets. About 400 by 400 m | The user calls it good enough to be the standard. `W3_PLAN.md` builds about 80 by 75 m by hand, the rest follows after W5 |
| **W4. Map and journal** (7) | Paper map with fog, own markers, goals | Nothing is shown that was not seen, read or heard |
| **Base, part 1** (old phases 17 and 18) | Claim the workshop, the flat or another house. Doors, locks, boards | As in `MILESTONE_2_PLAN.md` |
| **W5. Tools for growth** (5) | Room templates, side roads, gardens, wrecks, loot by building and region | The same seed gives the same world twice, and a test finds no blocked door or floating thing |
| **W6. The road west** (4) | Suburbs, bridge, countryside, places to sleep on the way | From the flat to the edge of the coast on foot without a pause |
| **W7. The coast and the family** | Nadia's house, her father, the harbour, what the day of arrival changes | Several arrival days played, and also a game that never goes |
| **Base, part 2** (old phases 19 to 22) | Water, generator, solar, vegetables | As in `MILESTONE_2_PLAN.md` |
| **W8. A living region** (6) | People, illness and events by region, simple when far away | A region changes while nobody is there, and the player can see why |
| **W9. Rest of the world** (4 and 8) | Rest of the city, industry, wilderness, quarantine, each as its own step | Each meets the standard of Linden |

Vehicles (milestone 9) and clans that hold territory (milestone 4) need their own plans. Roads and regions are ready for them: width, slopes and an owner for each area are part of the data from W1 on.

### Where this differs from the order in the brief
- **Loading is tested in W1 and not after the first area.** The measurement above shows it is the biggest risk. If it fails, it should fail with grey boxes.
- **The map comes before the expansion.** In more than one street people get lost.
- **Tools for growth come before the large expansion.** Otherwise the suburbs would be built by hand and then again.
- **Only the city and the industry get districts at first.** The brief asks for them in every region. The level exists everywhere in the data, so more can be added when a region is large enough to need them.
- **The coast is a seventh region**, because the family lives there.

## Check against the 15 acceptance criteria
| Criterion | Step |
|---|---|
| 1, 2, 3 Hierarchy, regions, unique sectors | W1 |
| 4, 5, 6 No seams, no separate levels, connected roads | W1 with grey boxes, W2 for real, again in W6 |
| 7 Interiors that fit their entrances | W2, W3, W5 |
| 8 Same seed, same world | W1, W5 |
| 9 Loot and changes persist | W2 |
| 10 Loot fits the place | W3 for Linden, W5 for all |
| 11 Distant places are cheap | W1, W6 |
| 12 Regions live on when far away | W8 |
| 13 The map reveals itself | W4 |
| 14 Clans hold areas | Data in W1, **play only with milestone 4** |
| 15 Can grow without a new design | W1, proven by W6 and W9 |

## Budgets for the RTX 4060 on Beautiful, first guess
60 pictures a second everywhere, no single picture over 25 ms while walking, at most 3 million triangles and 800 drawing calls, at most 3 GB of graphics memory, at most 25 MB before the first game starts. Slower computers get simpler distances but the same places. W1 measures and corrects these numbers.

## What W1 found
Measured on 2026-12-30 in the production build, Chrome, 1600x900, RTX 4060, sectors of 128 m:

| 1 km | Pictures a second | Slowest picture | Pictures over 25 ms | Waited for the ground |
|---|---|---|---|---|
| Walking, 9 minutes | 144 | 27.5 ms | 1 of 75,844 | never |
| By car, five times | 144 (measured three times) | 27.1 ms | 1 in all five | never |
| Control: standing still for 9 minutes, nothing loads | 144 | 62.5 ms | 2 of 77,787 | never |

The goal was no picture over 25 ms. To the letter it was missed by one picture. In that picture the loading, the physics and the drawing took about 1 ms together, and standing still has such pictures too, so they come from the browser or the computer.

Sector size: 64, 96 and 128 m were all driven once, before the physics was repaired, and all held 144 pictures a second. 128 m needs the fewest drawing calls (84, against 142 and 206) and stays.

Lessons for W2 and later:
- A shape has to be drawn once unseen before it is shown. The driver takes it in at the first real drawing, and a whole sector in one picture took about 50 ms.
- The game must let go of its own copy of a shape once the graphics chip has it. Keeping both took hundreds of megabytes.
- The grey blocks are plain. Real surfaces, shadows and light cost more for each triangle, so this proves the loading and not yet the drawing of W2.
- Large arrays must not be thrown away in the thread that draws. The browser stopped the picture for 16 to 34 ms to tidy up. They go back to the second thread.
- Walls and furniture that never move are one solid for each 64 of them, and hang on no body. 20,000 single ones on the shared body cost 10 to 15 ms after each change, grouped and without a body 0.1 ms. The places of today still use single ones on the shared body, so W2 has to move them over.
- Paths of people still have one grid for the one street. It becomes a grid for each sector in W2, when people need it there.

## Downloads
None for W1. W2 or W3 probably need free models for fronts, trees, a supermarket and a workshop. The list with sizes comes first, and nothing is downloaded without approval.

## Open decisions
Until the user says otherwise, the plan uses the suggestion.

| Question | Suggestion |
|---|---|
| How far is Nadia? | About 3 km, as on the map |
| Can her father be saved? | Yes, if the player comes early with the right medicine. Never certain |
| Can the family live with the player elsewhere? | Yes, with the community milestone |
| How does one get past the barrier? | Two ways: open the fence with a tool, which is loud, or wait until the soldiers leave after some days |
| Is the city the same in every game? | Yes. Only what is in it changes |

## Not certain
- Whether a browser holds these budgets with real houses. That is what W1 and W2 are for.
- How it runs on other computers and in Brave, Firefox and Safari. Only Chrome on this computer was measured.
- All names of places are suggestions.
