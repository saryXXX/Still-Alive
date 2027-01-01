# Testing log

## 0.43.1 (2027-01-01)

- Six things the user found in a full playthrough, all seen again in pictures before anything was changed.
- Seen in Chrome afterwards: crouching and sneaking from above and from outside, bolt cutters in the hands, cutting wire while the mouse moves, a limousine, a hatchback and a van forced open, the wall by the courtyard.
- Played with real keys: the saloon and the van forced with the crowbar while the mouse moved, then searched. "Search" is offered looking steeply down, down and almost level.
- New tests in `tests/playtest43.test.ts`: knees and eyes of a crouching body, every parked car from behind (shut and open, over its width) and from beside the rear wheel, the car on its springs, the wall.
- 796 tests, type check and build pass.
- Not tried: slower computers, Firefox, Safari, Brave. Crouching was looked at in two jackets only.

## 0.43.0 (2027-01-01)

- Seen in Chrome: the house from park and avenue, hall, landings and every room by day, at night with electricity, and at night after the power cut with the torch. Speeds in `W3_PLAN.md`, "What W3d found".
- Played in Chrome with real keys: in from the square, up the stairs, flat 11 opened and entered, the door of flat 22 forced with the crowbar and walked through, a drawer of the desk opened and searched, and the doctor's page found on the desk and read.
- A whole day played by a script (`tests/wholeDay.test.ts`) on Survivor and on Still Alive, by the rules of the game, every step from the front door to No. 4 and back walked, short cuts only inside the own flat: out of bed at 07:00 to the van, the room of the caretaker, market and pharmacy, home, over the cut wire after 22:00, through courtyard and park into both flats, home at 00:10, and to bed. Survivor wakes rested with 57 % food. Still Alive is woken at 05:00 by hunger, with no food left in the body and about 745 kcal found in the whole day. Nobody caught anything or died.
- Found by it: nothing that is broken. On Still Alive one day of searching does not feed one day of walking. That is how hard it is meant to be, but it is for the user to judge.
- New tests in `tests/number4.test.ts`: ways, glass, crowbar, locked doors, what is drawn from where, everything in reach of somebody standing there, loot on all levels, taken things after saving, older saves.
- 792 tests, type check and build pass.
- Not tried: slower computers, Firefox, Safari, Brave. The script meets people as they come, but never talks to anybody, and plays only one seed for each level.

## 0.42.0 (2027-01-01)

- Seen in Chrome: street front, gate, yard and hall by day with the roller door shut and open, at night with electricity, and at night after the power cut with the torch. Speeds in `W3_PLAN.md`, "What W3c found".
- Played in Chrome with real keys: the chain cut with bolt cutters, in through the yard and the steel door, the list of things to make at the bench, the bench searched, a locker opened, and the roller door forced with the crowbar and walked through.
- Found by looking: bricks stood upright on most walls of the city, older ones as well. A car under a roof was black, and had no floor from below. A crate stood in front of the gate.
- New tests in `tests/workshopHall.test.ts`: every way in, both directions, paths around lift, bench and racks, the roller door from both sides and with somebody under it, what the bench makes compared with the one at home, loot on all levels, others, saving, older saves.
- 771 tests, type check and build pass.
- Not tried: slower computers, Firefox, Safari, Brave. Nothing was made at its bench in the browser (only in the tests), and no whole day was played by a script.

## 0.41.0 (2027-01-01)

- Seen in Chrome: front, sales room, store, ramp and cage by day, at night with electricity, and at night after the power cut with the torch. Somebody walked in from the avenue by themselves. Speeds in `W3_PLAN.md`, "What W3b found".
- Found by looking: the windows were black from the street while the lamps inside burned. Light comes through the newspaper now.
- Found by the tests: a box, a trolley and a cart blocked three aisles, a column left only 70 centimetres beside the tills, and the cage held a second camping stove, although the game has one.
- New tests in `tests/supermarket.test.ts`: every aisle and wall walked, the ramp only when crouching, the cage, what is drawn from where, air, loot on all levels, taken things after saving, older saves.
- 754 tests, type check and build pass. The built game opens a save from 0.35.0 in the supermarket, in a folder of its own.
- Not tried: slower computers, Firefox, Safari, Brave. Nobody has played the supermarket by hand yet, no whole day was played by a script, and there was never more than one person inside while I watched.

## 0.40.1 (2027-01-01)

- Tried from 276 spots and angles along the west fence: the wire was offered along the whole gap, but at both ends, from two metres away, cutting stopped at once. A test now covers every spot where it is offered.
- Played in Chrome with real keys at 23:07 on day 2: the hint at the wrong part of the fence, cutting with the forward key still held and the cutters on the belt, climbing over, then eating four portions of crackers and a whole bottle from the menu.
- New tests in `tests/helpings.test.ts` and `tests/west.test.ts`. 739 tests, type check and build pass.
- The first attempt to publish stopped: one test with 21 damaged saves took 40 seconds at GitHub, and its limit was 30. It is now one test for each kind of damage, older limits of 30 seconds are 60 like the rest, and four machines share the tests.
- Not tried in the browser: eating until full at the pot, and the tap. Not tried at all: slower computers, Firefox, Safari, Brave.

## 0.40.0 (2027-01-01)

- Seen in Chrome: avenue, both side streets, square, park, both gates, by day, by night and in rain, and the view from the flat. Speeds in `W3_PLAN.md`, "What W3a found".
- The whole loop run through in Chrome on day 9, from the courtyard through the back gate, park, lane and avenue into the first street: 110 pictures a second, three of them slightly late. An earlier run was uneven for some seconds where it was stuck against a parked car in the old street. It did not happen again there in four tries, and the cause is not known.
- Found by looking: a hole where the wall of the courtyard should be, seen from the back of the park; empty planters; a notch in the path; puddles on grass.
- New tests in `tests/north.test.ts`: the back gate with both tools, both barriers, the loop, the closed ends, walls all around, who lives there, loot on all levels, taken things after saving twice, older saves on day 2 and day 40, what is drawn from where.
- 712 tests, type check and build pass. The built game opens a save from 0.35.0 on the avenue, in a folder of its own.
- Not tried: slower computers, Firefox, Safari, Brave. Nobody has played the new streets by hand yet, and no whole day was played by a script.

## 0.39.1 (2027-01-01)

- Found by the check of the online 0.39.0: after loading inside the launderette, the road was missing for a few seconds. Loading now waits for it, as it did in the street. Checked with the built game in a folder of its own.

## 0.39.0 (2027-01-01)

- Seen in Chrome: launderette, back room, courtyard, gate open and shut and shed, by day, the front and the yard also by night. Speeds in `W2_PLAN.md`, "What W2c found".
- A whole day from 7 in the morning on Survivor and on Still Alive, played by a script through the real rules, without pictures: looting, drinking at the tap, forcing the shed, 18 or more rounds between launderette and shed, going to sleep, saving and loading. Never stuck in the end, nothing lost, alive on both.
- Found by that day: somebody who stopped in the doorway to ask for something blocked the player for good. Fixed for every shop.
- Found by the new tests: the side of the red house could be walked through. Found by looking: the gate had no frame, bins were black, the door of No. 17 was black from outside, stripes on the wall of its hall, one black wall in all three rooms behind shops.
- New tests in `tests/courtyard.test.ts`: the way through launderette and yard, machines and tap, the gate as the only way in, the shed by bolt cutters, crowbar and blows, what is drawn from where, a resident in the doorway, a place for everything on all levels, taken things after saving twice, older saves.
- 690 tests, type check and build pass. The built game opens a save from 0.35.0 inside the launderette, in a folder of its own.
- The first attempt to publish stopped: two tests that built eight games each took longer than a minute at GitHub. They build fewer at a time now. Building a game takes 0.13 seconds longer than in 0.38.0, for the new rooms.
- Not tried: slower computers, Firefox, Safari, Brave. Nobody has played the new places by hand yet.

## 0.38.0 (2027-01-01)

- Played in Chrome: No. 17 from the street to the boards on the third floor, every room of both flats by day and by night, with and without electricity, doors open and shut, cupboards and drawers open. Speeds in `W2_PLAN.md`, "What W2b found".
- Going 54 metres away and back, twice: the rooms leave the graphics card and come back, with the same number of shapes and pictures each time.
- Found and fixed while looking: doors of the flats black from inside, a brick wall behind the bay window, damp patches on the wallpaper like rings, a cabinet too dark to see the tins in it, the street drawn behind walls.
- New tests in `tests/seventeen.test.ts`: walking from the street through every room, forcing 2B, doors that stay shut, windows where the front shows them, a place for everything on all levels, taken things after saving twice, older saves, rooms that come and go.
- 670 tests, type check and build pass. The built game opens a save from 0.35.0 inside flat 1A, in a folder of its own.
- Not tried: slower computers, Firefox, Safari, Brave.

## 0.37.1 (2026-12-31)

- Found by the check of the online version: the second thread looked for the street beside its own file. It worked in development, where both are in the same place.
- From now on the built game is tried in a folder of its own, `/Still-Alive/`, before publishing. Done for this version: a save in the new street opens without errors.
- One new test for it, 649 in all.

## 0.37.0 (2026-12-31)

- Played in Chrome: cutting the wire at night, climbing through, the gap on day 9, the new street by day and night, in rain and fog, and the view from the flat.
- Walk from the house to the far end and back: no hole, nothing stuck. Speeds in `W2_PLAN.md`, "What W2a found".
- Loading tested with a radius of 12 metres, so that both halves come and go: no hole.
- One save of an older version in 0.36.0 and here, nine views of the old street, shops and rooms: the same but for a sentence chosen by chance.
- Leaving out the doors upstairs: no pixel differs in seven views by day and by night. Leaving out tiny things: up to 39 pixels differ in the whole picture.
- On battery the computer is far slower, in this version and in the one before. One of today's walks, right after starting, ran at 37 pictures a second. The later ones did not.
- New tests: the barrier, the new street, what is left out from afar, walking through the gap to the far end, older saves.
- 648 tests, type check and build pass. The full run found five failures: one sound a hair too loud, and four tests that did not know the new street yet.
- Not tried: slower computers, Firefox, Safari, Brave.

## 0.36.0 (2026-12-30)

- Loading test in Chrome: 1 km walked, driven five times, and nine minutes of standing still as a control. Numbers in `WORLD_PLAN.md`, "What W1 found". One picture of the walk took 27.5 ms, the goal was 25. Standing still had two slower ones.
- Fixed while measuring: whole sectors taken in by the driver in one picture (50 ms), the browser tidying up large arrays (16 to 34 ms), and the physics after each change (up to 31 ms while the computer was busy).
- The game against 0.35.0: one save of 0.35.0 opened in both, eight views compared. The same but for sentences chosen by chance. Same items, people, time and temperatures.
- A crate taken in the loading test stays gone after going 1.3 km away and coming back, the others return.
- New tests: the world as data, loading, grey sectors (the same each time, no house in a road, equal heights along edges, walking across edges, grouped walls).
- 618 tests, type check and build pass.
- Not tried: Firefox, Safari, Brave and slower computers. Running 1 km was not measured, only walking and driving. The grey blocks have no shadows and no real surfaces, so they say nothing yet about how fast real streets are drawn.

## 0.35.0 (2026-12-29)

- Played in Chrome: fried potatoes on the stove, the camping stove and a fire; bean stew, pasta and a leftover stew by hand; all finished dishes; choosing what goes in; reading a card; the recipe book; boxing a meal and eating it from the box.
- Fixed while playing: the pan did not fit on the stove, red sauce in the pot before the tin was opened, a hand that was too fast for packets behind the board, the knee in the view on the ground.
- New tests: energy and water of every dish, each dish learned and cooked on every difficulty, food in the city against 0.34.0, cards that nobody takes, discovery, saves and old saves, food boxes, the pan.
- 589 tests, type check and build pass. The first attempt to publish failed, because one test cooked all dishes and ran out of time on the slower computer. It is one test for each dish now.
- Not tried: Firefox, Safari and Brave. A recipe as a present from a neighbour was not played by hand. Dishes were cooked with ingredients put into the backpack, not found over a whole game.

## 0.34.0 (2026-12-29)

- Played in Chrome: soup on the camping stove on the floor, the stove on a full table (progress bar), a fire laid, lit, cooked on and burned down, bottles filled from the pot, a jug and a glass of cloudy water, packing up.
- Fixed while playing: the fire was far too bright, flames seemed to drip from the pot, the gas flame could not be seen.
- New tests: boiling times, fuel, cartridges, weather, saves, old saves, cloudy water, what is found, and hands and wrists at both new places.
- 560 tests, type check and build pass.
- Not tried: Firefox, Safari and Brave. A whole game up to the day when the water turns cloudy was not played; that day was set by hand.

## 0.33.1 (2026-12-29)

- Reported: the wrist was bent at a right angle while cutting, vegetables came floating, and the board flew to the pot. All true.
- Filmed in Chrome: soup with carrot, onion and pepper, a tin, and again door, picking up, walking, running, hammer, knife, eating, drinking, spoon and phone.
- New tests: how far both wrists bend at every moment of every dish, and that nothing in the kitchen moves without a hand at it.
- 545 tests, type check and build pass.
- Not tried: Firefox, Safari and Brave.

## 0.33.0 (2026-12-29)

- Reported: the hands looked like two blobs and the fingers never moved. True: each hand was one fixed grip that was carried around, and only a cut-off piece of it was seen while walking.
- Filmed in Chrome: soup, a tin, eating, drinking, spoon, door, picking up, phone, walking, running, hammer, knife, a blow, building a workbench, climbing, crowbar.
- New tests: every finger moves while something is held and never bends into it, a hand closes finger by finger, an empty hand trails behind, no jumps from 15 to 144 pictures a second.
- 543 tests, type check and build pass.
- Not tried: Firefox, Safari and Brave.

## 0.32.1 (2026-12-29)

- Reported: the game seemed to ask for more ingredients although there were enough. Cooking itself was right: 184 of 184 random orders that were ready were cooked. The wording was misleading.
- Seen in Chrome with everything there, without oats, without power and with a pot in use. Nothing scrolls from 800 x 500 to 1920 x 1080.
- 539 tests, type check and build pass.
- Not tried: Firefox, Safari and Brave.

## 0.32.0 (2026-12-29)

- Played in Chrome: all four dishes prepared by hand and put on the stove; soup and porridge done, soup burnt and ruined; eating from the pot, drinking hot water, waiting beside it, walking away until the message comes, putting the work aside, emptying the pot. With reduced motion the cooking screen does the work.
- The cooking screen shows everything without scrolling from 800 x 500 to 1920 x 940, also without power.
- New tests: energy in equals energy out, time used, burning, boiling dry, cold and warm again, spoiling, power cut, save and load, damaged saves, older saves, empty bottles, and hands that reach and never jump.
- Fixed while testing: the pot stood beside the hot plate, and the hands jumped while tins were opened.
- 539 tests, type check and build pass.
- Not tried: Firefox, Safari and Brave, and a whole winter of cooking.

## 0.31.0 (2026-12-29)

- Played in Chrome: building, packing up, putting aside halfway and going on, pausing, setting up, and taking apart, in real time. Seen step by step from the front and from behind, at home and in the caretaker's room.
- Other keys do nothing while the hands are busy. Paused, the work stands still. With reduced motion the crafting screen does the same work.
- New tests: the pieces begin and end as what stands or lies there, never sink into the floor, and the hands never jump; the right one of two benches is packed up; a packed one is set up from the floor.
- The pause menu still fits with the new line, from 800 x 500 to 1920 x 940.
- 519 tests, type check and build pass.
- Not tried: Firefox, Safari and Brave.

## 0.30.2 (2026-12-29)

- Played in Chrome, at the caretaker's open workbench in full gear, at 45 combinations of window size and screen scaling: the layout never changes from one picture to the next, and there is no scrollbar.
- 46 pictures of the character were taken, all before the game was drawn and none after it.
- Descriptions of all 85 things: nothing cut off from 1240 x 700 to 1920 x 940.
- Dragging, dropping and the right-click menu with a real mouse at 1920 x 940, 1000 x 560 and 800 x 500: exact.
- Not tried: Firefox, Safari and Brave, and a real PC other than this one.
- 516 tests, type check and build pass.
## 0.30.1 (2026-12-29)
- Reproduced in the real game: 3 to 5 cm back and up, many times a second, between the caretaker's bench and the carton. Before the fix 43 of 240 ways of walking against things there did this. After it the eyes stand still.
- 516 automatic tests pass, types and build are clean. New `tremble.test.ts` fails with the old walking code. It walks against everything at that bench and in the flat.
- Pause menu measured at ten window sizes from 1024 x 768 to 1920 x 1080: nothing to scroll.
- Known: walking on top of low furniture along a wall can still bob by 1 to 2 cm.
- Not tested: Brave itself, Firefox, Safari, touchpad.
## 0.30.0 (2026-12-29)
- 503 automatic tests pass (six parts), types and build are clean. New: packed, saved, loaded and set up in another room without a board or nail lost, the caretaker's bench taken once and gone after loading, and a bench works from every place it can be built from.
- Real game (Chrome): refused with things on it, the caretaker's bench packed, carried home, set up by right-click.
- Found by these tests and fixed: the bench between two rooms.
- Not tested: a real older save, Firefox, Safari.
## 0.29.0 (2026-12-29)
- 500 automatic tests pass (six parts), types and build are clean. New: the place follows the look, stays out of the player's feet, is asked for first, and the outline stands exactly where the bench will. The search through the flat now uses eight directions with odd angles.
- Real game (Chrome): outline moved, turned with R and the wheel, red beside the armchair and refused with E, back with B, built askew where it was shown. 43 frames a second with the outline.
- Found in the game and fixed: the outline hung 29 metres below the flat.
- Not tested: a touchpad, a real older save, Firefox, Safari.
## 0.28.0 (2026-12-28)
- 498 automatic tests pass (six parts), types and build are clean. New `tests/workbench.test.ts`: every place in the flat where it can stand was tried in four directions, and no door, drawer or cupboard is within reach of it. Also building, saving, using, taking apart, and that it does not work through a wall.
- Real game (Chrome): built between living room and kitchen, things lay on it, the player stops at it, climbs over it and took it apart. 47 frames a second with it in view.
- Not tested: a bench in every possible place by eye, a real older save, Firefox, Safari.
## 0.27.0 (2026-12-28)
- 493 automatic tests pass (six parts), types and build are clean. New `tests/crafting.test.ts`: for every recipe the whole world is counted before and after, work is put aside and continued through a save, parts disappear halfway, the body interrupts, tools wear out and are repaired, saves of version 14 get their materials once.
- The first upload was stopped on GitHub: a test that builds four whole cities took 26 seconds there, and its limit was 20. Building the world takes as long as in 0.26.0 (about 0.45 s, measured with both). The general limit is 60 seconds now.
- Found by these tests and fixed: the last minute of a piece of work could run over.
- Real game (Chrome): at the workbench a box was begun, put aside at 52 percent and finished. A box on the floor was opened, and picked up with its contents. The nailed bat in both hands. All new things seen on the floor and on the bench.
- Not tested: how long work feels to a player, the new sounds by ear, a real older save, reduced motion, Firefox, Safari.
## 0.26.0 (2026-12-28)
- 474 automatic tests pass (three parts), types and build are clean. New `tests/candles.test.ts`: matches and wax are counted to the last one, flames go out where they must, light stays between walls and leaves through open doors, saves of version 13 are read, an easier difficulty reaches every save of that run and no other.
- Real game (Chrome), at 22:00 without electricity: lit from the inventory with the mouse, set down with G, light from the living room into the dark hall through the open door. Lowered from Survivor to Story in the pause menu: same place, same minute, same things, candle still lit.
- Speed: 53 pictures a second without and 50 with six candles, 20.8 ms in the middle in both.
- Not tested: a real older save, reduced motion, Firefox, Safari.
## 0.25.2 (2026-12-28)
- All automatic tests pass (three parts), types and build are clean. New: worn things weigh nothing, taken off they count, clothes go on with the heaviest load.
- Real game (Chrome): weight before, while and after wearing a jacket.
## 0.25.1 (2026-12-28)
- Found on the live page: "1021101 of 1394059 bytes arrived" for the cars, minutes after the older version had been open. All automatic tests and the build were run again with the fix.
## 0.25.0 (2026-12-28)
- 457 automatic tests pass (three parts; one still checked that nobody runs with too much weight, was changed to the new rule and run again), types and build are clean. New: running legs (feet stay where they land, knees bend forward, bones keep their length), bags within bags, 6,000 random moves with filled bags and a save at the end, running while overloaded.
- Real game (Chrome): cabins, boots and lids of all seven cars from several sides, the van with its leaves open, a bag opened, filled by a click and by dragging, an overloaded run, walking and running straight ahead and looking down.
- Luggage in cars: seen in all seven boots and through all front doors. New `tests/cargo.test.ts`: it shows exactly while something is inside, also after loading, rests on floors and cushions, and pokes through nothing.
- Not tested: how the walk feels in motion to a person (only pictures and numbers), a real older save, reduced motion, Firefox, Safari.
## 0.24.1 (2026-12-28)
- Reproduced: E on the open door of every car threw "reading 'label'", and afterwards moves of items elsewhere threw it as well.
- In the browser: seats and boots of all seven cars open in about 0.2 s with the right name and things. Pharmacy: frames at 7 ms, items move within 0.05 s.
- Crouching: eye height 0.93 m before, during and after inventory and phone.
- New `tests/cars.test.ts`: names of all places, floors of boots, lids from behind, both sides of doors. With the old car file three of the four fail.
- Not tested: other browsers, a real older save.
## 0.24.0 (2026-12-28)
- 441 automatic tests pass (three parts), types and build are clean. New: better things do more, every weapon has numbers and can be held, the path of both blows of each class, new things are in the world and reach older runs once.
- Real game (Chrome): pictures of all 21 new things, all six new weapons in the hand, first and second blow, the caretaker's door opened with three blows of the axe, two full outfits on the figure, weapon details in the inventory.
- Not tested: the speed and weight of the blows by feel, an army pack in an older run whose boot is full (then it is not there), Firefox, Safari.

## 0.23.0 (2026-12-28)
- 438 automatic tests pass (three parts; two loud sounds and one test were corrected and run again), types and build are clean. New: locks by seed, forcing and breaking windows, the alarm and its end, steel doors by force and by blows, all of it in a save, older runs get the new things, people remember noise, weapon classes and the path of a blow.
- Real game (Chrome): all seven cars open, a window broken with the pan, a car door forced, the three new rooms opened and seen from inside, the light in both shops worked out again, the van's leaves and the coupe's boot from close up.
- Not tested: how the horn and the breaking glass sound, beating a door in by hand in the real game (only automatically), Firefox, Safari.

## 0.22.1 (2026-12-28)
- 423 automatic tests pass (three parts), types and build are clean. New: filling portion by portion, and only the thing that was asked for.
- Real game (Chrome): jug, bottle and canister filled one after the other at the kitchen tap in nine pictures, a pharmacy drawer opened, the register from both sides, the goggles in the bag and on the figure.
- Not tested: filling at the bath and basin with the new animation, interrupting it by walking, Firefox, Safari.

## 0.22.0 (2026-12-28)
- All automatic tests pass, types and build are clean. New: packets in piles with one open, piles as old as their oldest, 6,000 random moves that keep every portion, backpacks that carry weight, the timing of the break-in, where it works from, the lid in a save. Four older tests now use the limit with a backpack on.
- Real game (Chrome): kitchen table, shoe stand, breaking into the car at twelve moments, refusal from the side, no inventory and no walking meanwhile, search afterwards, save, reload and continue.
- Not tested: the break-in with reduced motion in the real game, how the new sounds feel (only their data is checked), Firefox, Safari.

## 0.21.1 (2026-12-28)
- 414 automatic tests pass (three parts), types and build are clean. New: stacks to ten, empty jugs and filling one or all, bath tap, swaps with a storage keep both things. Two older tests were set up anew because the tin limit changed and empty bottles now exist.
- Real game (Chrome): F and right click at the bath, drinking from the jug, bedside drawer open and closed, swap with its message, take all, climbing a car and a suitcase, climbing with the pan in hand.
- Swap report: 500 random drags with the real screen lost nothing.
- Not tested: Firefox, Safari, a real save from 0.21.0 (the update of old saves is only covered by automatic tests).

## 2026-12-28, 0.21.0
All 410 tests pass, in three parts. Played in Chrome on the RTX 4060 at 1902x984 with real keys and mouse (gear was handed out by script):
- Climbed the roof of the estate car (1.7 m), a suitcase and a crate.
- Inventory: swapped water and milk by dragging, menu of the right button, ate an apple inside the wardrobe without taking it, Take all with F, goggles put on by dropping them on the figure, belt places with number keys, a full backpack refuses to come off.
- Torch at night in the street, belt with key 1 and the wheel. Boot of the estate car: locked, forced with the crowbar, searched.
- A knife in the hand near somebody: they say so, trust falls to -7, others hear of it.
- Page reloaded: belt, held tool, backpack and trust are back.
- Street at night with the torch: 67 to 144 pictures a second.

**Not tested:** Firefox, Safari, the Intel chip, a real save of 0.20.0 (only its conversion in tests), narrow windows, playing through a whole day with the new gear, whether trust changes at the right speed.

## 2026-12-28, 0.20.0
All 380 tests pass; four ran into their time limit while the test browser was drawing at the same time, and passed alone. Played in Chrome on the RTX 4060 at 1902x984, Balanced: every shot of the news, closed door of 9C, door and tap of 9B, body, lift from 9 to 0, lobby, house door, both shops, facades, suitcase, a man asking for medicine. No errors. Time per picture beside 0.19.2 (which had chosen Beautiful): street 19.1 ms (before 19.3), lobby 14.9 (15.9), avenue 13.0 (16.6), flat 15.2 (17.6), in an invisible browser that runs slower than a visible one.

**Not tested:** Firefox, Safari, the Intel chip, the pharmacy displays after the last change of light, the street at night, snow on the new roofs.

## 2026-12-27, 0.19.2: jumping, front door, late gifts, flicker
| Check | Result |
|---|---|
| The new tests for the front door and for flicker, run against the stairwell of 0.19.1 | Both fail, as they should; pass now |
| Real keys: open the front door, step out, shut it (by script), look at it from the landing, E, walk in | Pass |
| Real keys: ask a stranger without painkillers, come back after 20 seconds with some, E | "Give painkillers to", she thanks |
| Real keys: one jump in the hall | feet 0.46 m, eyes 0.44 m |
| Teo's bedroom from the place of the user's picture | No flicker |
| Jumping against the ends of the street and all around the landing (automatic) | Nobody gets out |

**Not tested:** how a jump feels and sounds to a person, jumping onto every piece of furniture, other browsers.

## 2026-12-27, 0.19.1: play test on the user's PC
Chrome with an empty profile, real key presses and a captured mouse, 1902x984.

| Check | Result |
|---|---|
| New game, get up, phone, all doors of the flat, nine floors down, lobby, street, market, searching a car, taking food, giving it to a woman who asked | Pass, never stuck |
| RTX 4060, Beautiful | 144 pictures a second (the most of the screen) in the flat, on the stairs, in the street and in the market; one picture takes about 6 ms |
| Freezes on the first way down, before and after | nine of up to 3352 ms / none, slowest picture 14 ms |
| Stops while waking up for the first time, before and after | 2957 ms together, worst 986 / 576 ms, worst 166, still in the dark |
| Street files held back until after the start, before and after | 2 surfaces failed / 0 |
| Recordings with Internet Download Manager running, before and after | taken away / all arrive |
| Intel UHD, as Chrome does it by itself | Automatic picks Fast at 60 % sharpness: 76 a second in the flat, 103 in the street |

**Not tested:** how it sounds (the test was muted), Firefox (not installed), Safari, climbing the stairs, the pharmacy, a night outside.

## 2026-12-27, 0.19.0: bounced light, headlamps
| Check | Result |
|---|---|
| Same views with and without bounced light: living room (noon, 2:00 without lamps), bedroom (noon), hall (lamp on; lamp off with doors shut and open), stairs (22:00), market (noon) | Pass |
| Bedroom at 17:00, living room with lamps at 21:00, downstairs, pharmacy, Teo's, stairs at noon, low and balanced level | Looked right, seen before eyes were made to adapt more in dim rooms |
| Time for a picture in the test window, Intel UHD, before and after | low 14 / 14 ms, balanced 18 / 18 ms, high 27 / 29 ms in the flat; at most 3 ms more, on the stairs on high |
| Headlamps from 1.5 m, by day and at dusk | Pass |
| Adding up the light again while a door moves | 0.5 ms, at most 1.3 ms |
| Types, 352 tests, build | Pass |

Fixed on the way: the highest floor had the shade of a flight of stairs that is not there; undersides of the stairs turned blue at night; the hall without a lamp was too dark to find the way.

**Not tested:** the RTX 4060, Firefox, Safari, a real walk with mouse and keyboard.

## 2026-12-27, version 0.18.0: cars and people (branch `cars-people-0.18`)
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 345 of 345 pass. New: bodies are whole, nobody sinks or floats in any movement, standing feet slide less than 8 cm in a full stride |
| Looked at: all cars, all eight people, every movement, on each picture level, at night, in rain and fog, in the shop | Pass after closing masks and correcting how people sit |
| Six people and the cars in view, 1280 x 960, Intel UHD | At most about 4 ms more than without people, close to the noise of the measurement |
| Somebody new appears | Slowest picture 52 ms, once 147 |
| Preparing everything after the start | One picture of 165 ms |

**Not tested:** the RTX 4060, Firefox, Safari, a real walk with mouse and keyboard.
## 2026-12-27, version 0.17.2: stairwell and hall (branch `stairs-0.17.2`)
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 344 of 344 pass |
| Looked at: ninth and eighth floor, turns, lobby, hall, on Beautiful and Fast, by day and at night, without power | Pass after closing seams and frames |
| Walk by script from the ninth floor to the lobby, Balanced, Intel UHD | Middle 9 ms, slowest 52 ms |

**Not tested:** the RTX 4060, Firefox, Safari, a walk with real mouse and keyboard.
## 2026-12-27, version 0.17.1: fixes from the playtest (branch `fix-0.17.1`)
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 344 of 344 pass |
| Bedroom and hall on Beautiful, with and without a hand in the picture | Same furniture, same light |
| Number plates on the ninth floor | Readable |
| Walk by script from the ninth floor to the lobby, Balanced, Intel UHD | Slowest picture 63 ms instead of 367 (once 742), middle 12 ms instead of 20 |

**Not tested:** the RTX 4060, Firefox, Safari, a walk with real mouse and keyboard.
## 2026-12-27, version 0.17.0: fog, beams, smoke, wind, motion blur (branch `graphics-3-air`)
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 341 of 341 pass |
| Looked at: fog in the morning, mist with sun, sunset with wind, noon, night with fires, cold morning with steam, a fast turn | Pass after thicker smoke, softer steam and halos, stronger shafts |
| Time for one picture, 1800x1012, Intel UHD, four views | Fast 12 to 15 ms, Balanced 18 to 21, Beautiful 42 to 45. The new things cost 3 ms at most on Fast |
| Brightness and contrast in mist, fog, dense fog and foggy night on all levels | Brightness within 3 %, contrast within 10 % |

**Not tested:** the RTX 4060, Firefox, Safari, a walk with real mouse and keyboard.
## 2026-12-27, version 0.16.0: photographed skies (branch `graphics-2-skies`)
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 331 of 331 pass |
| Looked at: sunrise, noon with clouds, evening, dusk, night, rain, storm, snow, view from the window | Pass after finer stars and calmer shade |
| Time for one picture with and without the photos, taken in turns, Fast, four views | No difference beyond the noise (under 1 ms) |
| Brightness and contrast in fog, at night, at noon and in the evening, with and without the photos | Within 2 % |

**Not tested:** the RTX 4060, Firefox, Safari, a walk with real mouse and keyboard.
## 2026-12-27, version 0.15.0: light, shadows and picture levels (branch `graphics-1-light`)
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 326 of 326 pass |
| Looked at: street in the morning, at noon, evening, dusk, night, in rain, snow and fog; market; flat; view from the window | Pass after fixing floating shadows and a dotted pattern in dark corners |
| Drawing distances first, ten views with and without | Not one pixel differs |
| Fog and night on the three levels | Same brightness within 6 %, same contrast within 4 % |
| Pause menu: every level, kept after a reload | Pass, no graphics errors |

Middle time for one picture, 1800x1012, Intel UHD, clear, about 13:00:

| View | 0.14.0 | Fast | Balanced | Beautiful |
|---|---|---|---|---|
| Street, west | 13.1 ms | 11.4 ms | 17.1 ms | 37.8 ms |
| Avenue | 12.3 ms | 10.8 ms | 15.0 ms | 38.7 ms |
| Towards home | 14.9 ms | 14.6 ms | 18.7 ms | 41.7 ms |
| Hall of the flat | not measured | 15.3 ms | 23.7 ms | 42.9 ms |
| Kitchen | not measured | 18.2 ms | 23.9 ms | 44.0 ms |

**Not tested:** the RTX 4060 (the test browser uses the Intel chip), Firefox, Safari, a walk with real mouse and keyboard, stepping down by itself on a slow computer (only in a unit test).
## 2026-12-27, version 0.14.0: balance and full test (branch `phase-13-balance`)
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 313 of 313 pass |
| The whole loop on foot in one test: flat, stairs, street, market, taking things, risky air, home, sleep, save, reload | Pass, the loaded run is identical |
| Every level starts, runs and saves | Pass |
| Browser: take food in the market, sleep through the menu, reload the page, Continue | Same time, place, body and items |
| Browser: someone asks for water, giving it | One portion gone, thanks, a true hint |
| Risk and supplies on three levels | See `MILESTONE_1_STATUS.md` |
| Drawing, 1800x1012, Intel UHD | 20 to 25 ms |

**Not tested:** real mouse and keyboard for a whole trip (the test browser cannot capture the mouse), listening, the RTX 4060, Firefox, Safari.

## 2026-12-27, version 0.13.0: people (branch `phase-12-people`)
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 311 of 311 pass |
| Five people walking for half an hour, street and both shops, through doors | Nobody stuck for longer than 6 seconds, nobody inside a wall or in the air |
| 25 random ways through the district | Never through anything |
| Asking | Comes to talking distance and no closer, says the need, gives up after about 15 seconds |
| Giving | One portion leaves the bag, thanks, then a true hint |
| Wary people | Never closer than their distance |
| Noticing | Not through walls, from behind, or in thick fog |
| Coming and going, 20 game hours watched from the middle of the street | Nobody appears or vanishes in view |
| Risk | Closer, longer and indoors are each worse; healthy people add nothing |
| Saves of version 6 | Open, with an empty district that fills again |
| Browser, looked at: faces, coats, walking, coughing, searching, sitting, asking, market | Pass |
| Six people in view, 1024x768, Intel UHD | About 2 ms more per picture |

Fixed on the way: doors stopped nobody who walked, people jumped onto a swinging door, faces were turned inside out.

**Not tested:** listening to the voices, a long walk among people by hand, the RTX 4060, whether their number feels right.

## 2026-12-27, version 0.12.0: disease (branch `phase-11-disease`)
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 296 of 296 pass |
| 600 people, two hours in bad air | Between 6 and 35 % catch it, never all or none |
| 200 people, 20 days in clean air, cold, wet and worn out | Nobody catches it |
| Two weeks with a trip to the market every day, 120 people on each level | Story 9 %, Survivor 36 %, Still Alive 63 % catch it |
| 200 ill people with good care on Survivor | Between 28 and 52 % recover (set: 40 %) |
| Signs after catching it | None for at least 22 hours |
| Every text about the body and the air | Names no disease, infection or stage |
| An ordinary bad day and the first stage | Same signs, same line on the screen |
| Air: closed rooms, a door to the street, frost, heat, flat 9B | Pass |
| Saved, loaded, slept six hours on both sides | Exactly the same |
| Saves of version 5 | Open healthy |
| Browser, looked at: first signs, second and last stage with failing sight | Pass |

Fixed on the way: a loaded run moved the air a little earlier than the saved one, and rolled other numbers.

**Not tested:** a whole illness played by hand, listening to the coughs, whether the balance feels fair.

## 2026-12-27, version 0.11.0: weather and seasons
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 273 of 273 pass |
| Simulated years, four seeds on each of four levels | Winter about 0 degrees, summer about 22, snow only in the cold half, heat only in summer, storms below 30 % of any season, more storms on harder levels |
| Changes within a minute, twenty days | Rain, snow, fog, clouds and temperature never jump |
| Forecasts one hour ahead | Mostly right, sometimes wrong or missing |
| Rain and cold in the game: only outside; wet clothes chill faster; six hours at 16 degrees do no harm; two hours at -6 do not kill, two days do | Pass |
| Saved on a frozen day with snow, page reloaded, Continue | Same weather, snow, wet clothes and warmth |
| Saves of version 4 | Open warm and dry |
| Browser, looked at: rain, storm by day and night, lightning, fog, snow, snowstorm, footprints, view from the window, barometer, gauges, shops and stairs | Pass after fixes below |
| Drawing one picture in the street, 1600x1000, Intel UHD | Clear 25 to 34 ms, storm 25 to 27 ms |

Fixed on the way: puddles without reflections (a value was missing in the light outside the flat since phase 9), shops shining through fog, dark lines of litter under snow, the weather being worked out sixty times a second.

**Not tested:** 60 pictures per second on the RTX 4060 (the test browser uses the Intel GPU, where a storm is no slower than a clear day, but both are below 60 at full resolution), listening to the new sounds, a whole winter played by hand, Firefox, Safari.

## 2026-12-27, version 0.10.0: city district
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 246 of 246 pass |
| On foot in code: hall, nine floors down, lobby, street, and back up; both shops; 9B with the key | Pass |
| Running against everything on the landing (40 directions) and in the street (60) | Nobody falls, leaves or climbs out |
| Supplies: fewer on each harder level, same for the same seed; taken faster on harder levels, never at home or where the player is | Pass |
| Survivor, day 63 | The market is empty |
| Saved in the market, page reloaded, Continue | Same place, doors, time and items; 4.6 s |
| Saves of version 3 | Get the city, with less in it on a later day |
| Death in the street, on the stairs and in 9B | Body lies on the ground there and survives a reload |
| Browser, looked at: landing, stairs, lobby, street by day, by night, without power, market, pharmacy, 9B, view from the window, dropped items | Pass after fixes below |
| Built game: all files arrive, no console errors | Pass |
| Drawing one picture, 1280x960, Intel UHD | Living room 21 ms, landing 8, street 17 to 23, market 12, pharmacy 13 |
| One step of the simulation | 0.5 to 1 ms |

Fixed on the way: gaps in the stairwell through which the sky was seen, black metal outdoors, things blocking the way on three landings, a ramp that hung too high on every second flight.

**Not tested:** the RTX 4060 (the test browser uses the Intel GPU), playing it through by hand with a real mouse, listening to the new sounds, Firefox, Safari.

## 2026-12-26, version 0.9.2: first start
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 228 of 228 pass |
| Slow test connection (limit 260 KB/s), built game: from Begin to the news | 2.5 s; 43 s when the news waited for everything |
| Rooms arriving during the news (600 KB/s) | One pause of 0.14 s, no errors |
| News skipped before the rooms are there | Bar goes on with the real amount, then the morning begins |
| After the news | About 3.5 s of building, with the bar |
| A download broken off once; a file that is missing | Fetched again; clear message with the file name |
| News voices after a real click | Played |
| Old and new models; old and new fabrics from close up | Same shapes; no visible difference |

**Not tested:** the published version, other browsers, smoothness of the news in a visible window.
## 2026-12-26, version 0.9.1: walking and footsteps
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 224 of 224 pass, 8 new |
| Dropped steps on an empty floor, 36,648 updates in 18 directions | 668 before, 0 now |
| Change of speed of the head from one update to the next, on average | Up and down 30% less, sideways 43% less, roll 58% less |
| Browser, hall at 144 pictures a second: walking, stopping, running | No jumps; seven steps in turn, left and right, the last one quiet |
| Footsteps measured in the browser | All recorded versions loaded. Walking is about as loud as a drawer or door nearby, sneaking barely above silence |

**Not tested:** how the steps sound to a person, how walking feels with a real mouse, other browsers.
## 2026-12-26, version 0.9.0: hands, news, menu sound, transfer, gauges
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 216 of 216 pass, 28 new |
| Grips: skin against held shape, all sizes | Fingers within 1 mm, nothing deeper than 2.6 mm, no joint past its limit |
| Browser: 12 meals, phone, call, thumb on the glass, reaching for a door, an item and a switch, running | Looked at one by one, no gaps or torn skin after two fixes |
| Browser: news from warning to waking up, by itself and skipped with Space | Pass. 77 seconds, in step with the real clock (3.9 of 4.0 s) |
| Numbers in the spoken news, on the map and in the ticker | The same, and only rising |
| Menu sound, measured per channel | Music, surroundings and effects heard separately; music at 0 is silent while the rain goes on |
| Transfer with a real mouse | One, Shift for the stack, joining stacks, overflow into pockets, full pockets, full fridge, nothing lost |
| Gauges | Hidden by H and by the button, thirst below 7% still shows, choice kept after reload |
| Pause menu at 1366x756 and 1366x700 | Fits without scrolling |
| Leaving and continuing a run, twice | Graphics memory the same each time |

**Not tested:** how anything sounds to a person, real mouse look (the test browser cannot capture the pointer), other browsers, small phones, the reduced-motion setting of the system, the RTX 4060.
## 2026-12-26, version 0.8.2: phone, inventory, walking, reaching hand
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 188 of 188 pass, 8 new: steps and head movement, reaching hand, place of the phone at four window sizes |
| Browser: messages open on the phone, P puts it away, answering, Nadia's call | Pass, no console errors |
| Browser: door, lamp, water bottle and postcard with the reaching hand | Pass, each acts on touch |
| Inventory with a real mouse: drag to a cell, double-click across, drop outside, R, eat | Pass |
| Inventory with the fridge open at 1920x935, 1366x700, 1344x756 | Everything fits, cells 66, 45 and 51 px. At 700x674 it scrolls down |
| Phone at 646x600 | Fits, text 13 px, messages scroll |
| Footstep sound against the step seen | Together, within 3% of a step |
| Setting "Move the view with every step" off | View stays level |
| Render cost, 1344x756, same scene | 25.3 ms, 26.8 ms with a reaching hand, 28.4 ms while running |

**Not tested:** real mouse look while walking (the test browser cannot capture the pointer), how the movement feels, the reduced-motion setting of the system, other browsers, the RTX 4060.

## 2026-12-26, new menus
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 180 of 180 pass with 6 workers. With one per core, 2 ran out of time |
| Browser: title, difficulty, arrows, arrow keys, locked choices, load list, continue, pause, quit to title | Pass, no errors |
| Difficulty screen fits without scrolling at 1366 x 700, 1440 x 810 and 1920 x 935 | Pass |
| Drawing one menu picture at 1800 x 1012 | 5.2 ms, before 2.6 ms |

**Not tested:** reduced motion in a real browser, Firefox, Safari, slower computers.

## 2026-12-26, real voices and Nadia's call
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 180 of 180 pass |
| Recordings | All 29 exist, words equal the captions, length fits. Pronunciation signs read through, 5 corrected |
| Browser: wake up, phone out of the pocket, answer "coming", ringing, answering, call to the end, list arrives | Pass, no errors |
| Browser, measured above 250 Hz | News -20 dB in its room and -32 dB in the bedroom, Nadia -20 dB (both lowered by about 2 dB afterwards) |

**Not tested:** the recordings were not listened to by Claude. The game was stepped by hand because the window was covered, so smoothness was not judged.

## 2026-12-26, phase 8
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 172 of 172 pass, 60 new |
| All 36 sounds, every version | Finite, within limits, no click at either end, loops close without a jump |
| Opening | No jump of the camera, ends exactly where the player stands, phone in view |
| Goals | A whole first morning for staying, and packing for leaving, in the real order and out of order |
| Saves | Story round trip; a version 0.7 save opens without the introduction |
| Browser: new game, phone, answer, television, pause, volume, power cut, quit | Pass, no console errors |
| Browser, measured above 250 Hz | Television -22 dB in its room, -40 dB in the bedroom behind two doors; silent when paused and after quitting |

Fixed on the way: the city was as loud as the television and covered its voice.

**Not tested:** nobody has listened to the sounds yet, they were only measured. The spoken English broadcast (this computer has only French voices), headphones and spatial hearing, reduced motion in a real browser, Firefox, Safari, the RTX 4060, and a player who has never seen the game.

## 2026-12-26, dark window walls
The wall around a window got too little light bounced back from the room, and a closed curtain gave the room almost none.
Bedroom wall in the picture (green, 0 to 255): 07:00 curtains closed 9 to 29, noon closed 17 to 45, noon open 66 to 92. Lamp at night unchanged (100, 99). Living room and kitchen looked at by eye.

## 2026-12-26, phase 7
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 112 of 112 pass, 20 new |
| Save and load | Equal in every value, and both runs stay equal through the next 6 hours of sleep |
| Damaged saves | 20 kinds of damage refused with a reason; a newer version says so |
| Death rules | Each of the four, with several runs side by side, a late write and a custom difficulty |
| Next survivor | No item lost or copied, body on free floor and in reach in 5 places, survives a reload |
| Browser: leave the page, close the tab, reload | Continues where it stopped |
| Browser: all four deaths, search the body, take its backpack | Pass |
| Browser: damaged save and unreadable record | Message shown, other saves still listed |

Fixed on the way: closing the page did not save, because the browser dropped a write that was still open.

**Not tested:** a full disk or private mode in a real browser (only simulated), a crash of the computer, two tabs playing the same run at once, Firefox, Safari, the RTX 4060, several days played by hand.

## 2026-12-26, phase 6
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 92 of 92 pass, 21 new |
| Every door, drawer and flap moved through its full swing | None enters a wall or other furniture (8 did before the fix) |
| 30 days of eating, drinking and sleeping, on every level | Survived with full health, 10 hours of sleep or fewer a night |
| Food in the cupboards, 40 random homes for each level | Falls from level to level, lasts more than 1.5 days on Still Alive |
| Browser: warnings, drinking raises water, sleep, waking early, collapse, death, new run | Pass, no console errors |

**Not tested:** a real multi-day playthrough by hand, real mouse capture, reduced motion, Firefox, Safari, RTX 4060.

## 2026-12-26, eating, taps, cuts, expiry
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 71 of 71 pass |
| Cuts | Exact day on all four levels, once, for good; lamps, taps, clock, city windows and cooling follow |
| Expiry | The shown time matches hour by hour ageing in room, fridge and freezer, before and after a cut; tins, jerky, dried fruit still good after a year |
| Meals | Every edible item has a movement of 2 to 5 seconds and uses exactly one portion, also when pressed twice; every bite leaves one solid piece |
| Browser | Drinking milk from the open fridge, kitchen and bathroom tap, filling a bottle, evening power cut with its message, dry tap, expiry texts: no console errors |
| Start of a run | 1.6 s after pressing Start (21 s before moving the sculpting to background threads); shapes ready 3.4 s after opening the page |
| Frame with hands, 808x842, Intel UHD | 13 to 16 ms, no stutter on the first bite |

Fixed on the way: bottle neck cut off near the eyes, crumbs floating after a bite, the item staying on the shelf while in the hand.

**Not tested:** playing in the user's own browser with a captured mouse, the RTX 4060, the reduced-motion setting, Firefox, Safari.

## 2026-12-26, phase 5
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 62 of 62 pass |
| Moving items | Every pair of places, full grid, overweight, partial stacks, turning, shelf edges; 6000 random moves lose or copy nothing |
| Supplies | Fit for 100 seeds on every level; average of 40 seeds falls with each level; never come back in 20 days |
| Browser: drag, double-click, drink, turn, refuse, drop outside, take with E, close | Pass, no console errors |
| Layout | 1440x810, and 646 px wide without scrolling |
| Two restarts | Stable: 143 and 144 geometries, 162 textures |
| Frame, 807x842, Intel UHD, by day | kitchen 14 ms, living room 13 ms (95th percentile 18 and 16) |

Fixed on the way: things put down inside an open fridge were not cooled, the back of a fridge shelf was not recognised, an inventory too tall for a narrow window.

**Not tested:** real mouse look with a captured pointer, the RTX 4060, Firefox, Safari, long play for balance.

## 2026-12-26, look rework
| Check | Result |
|---|---|
| Type check, production build, 38 unit tests | Pass |
| Same views before and after, day and night | Checked by eye in all five rooms and out of the window |
| Frame, 1800x1012, Intel UHD, by day | 12 to 21 ms (living room 33 ms before skipping lamps that are off) |
| Same at night with every lamp on | 11 to 27 ms |
| Start of a run | about 1.5 s; about 8 s the first time after an update |
| Download size | 10 MB of models and pictures |

Fixed on the way: suitcase blocking the hall when the bedroom door is open, hall light leaking into the kitchen corner, towel shadowing itself, pitch-black bathroom.

**Not tested:** real mouse look, the RTX 4060, sustained FPS in a visible window, Firefox, Safari.

## 2026-12-26, phases 3 and 4
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 38 of 38 pass |
| Movement | Same distance at 30, 60 and 144 FPS; no passing through walls at 13 angles; corners, stairs, tables, low ceilings |
| Apartment | Every room reachable; running in 8 directions from 5 places never leaves it; every opening thing opens and closes fully; a blocking door frees the player |
| Browser, simulated keys | Walk, run, crouch, use, read, close note, pause, resume, sensitivity, quit and restart: pass, no console errors |
| Memory after three runs | Stable: 77 geometries, 19 textures |
| Start of a run | about 1.6 s |
| Frame, 1800x1012, Intel UHD | 20 ms before tuning; 17 ms at 85% resolution, 20 ms while a door moves |

Fixed on the way: doors blocking each other in the hall, light leaking at wall corners, cups without an inside, a 6.5 s freeze when starting.

**Not tested:** real mouse look with a captured pointer (the test browser refuses it), sustained FPS in a visible window, the RTX 4060, Firefox, Safari.

## 2026-12-26, phases 1 and 2
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 19 of 19 pass: clock, loop at 30/60/144 FPS, events, day light, difficulty data and rules |
| Browser: title, new game, begin, pause, resume, quit to title | Pass, no console errors |
| Keyboard: Enter, arrow keys, Escape | Pass |
| Custom: a change selects Custom, undoing it restores the level | Pass |
| Death and saving rules stay consistent in the menu | Pass |
| Pausing stops the clock | Pass |
| Production build hides unfinished settings and Custom | Pass |
| 390x844 layout, new-game screen | Pass, no sideways scrolling |
| Render cost, 1800x1012, Intel UHD | median 3.5 ms, 95th percentile 6 ms, 3 draw calls |

**Not tested:** sustained FPS in a visible window (the test pane was hidden, which limits frames), the RTX 4060 (the browser used the Intel GPU), Firefox, Safari, real phones, reduced motion.
