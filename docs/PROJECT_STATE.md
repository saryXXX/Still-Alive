# Project state
Updated 2027-01-01

- **Online:** 0.43.1 (`main`) at https://saryxxx.github.io/Still-Alive/, published 2027-01-01
- **Milestone 1, playable survival prototype: built.** Phases done: 1 foundation, 2 difficulty core, 3 movement, 4 apartment and look rework, 5 items and inventory, plus eating animations, taps, power and water cuts, expiry dates, 6 needs, sleep and death, 7 saving and death rules, 8 opening and sound, 9 city district, 10 weather and seasons, 11 disease, 12 people, 13 balance and full test
- **Milestone 2, a safe base:** phases 14 to 16 done (light, crafting, cooking). Phases 17 to 22 are woven into `WORLD_PLAN.md`
- **The larger world:** approved on 2026-12-30, W1 (foundation and loading test), and all of W2 (barrier and new street, house No. 17, launderette with courtyard and shed) built. W3 (avenue and park, supermarket, workshop, house by the park) built, waiting for the user's word on whether Linden is the standard
- **Now:** playtest C by the user and a friend is still open (`CURRENT_TASK.md`). What works and what does not: `MILESTONE_1_STATUS.md`
- **Next:** W4 (map and journal), on the user's word. Then W5 to W9 in `WORLD_PLAN.md`. The rest of the graphics techniques (`GRAPHICS_PLAN.md`) need downloads: list and sizes first
- **Tools for Claude** (skill packs, Unity MCP): `TOOLS.md`

## Works
- Title, difficulty choice with icons and arrows in front of a rainy window with a burning lamp, game clock, day and night light, pause with mouse sensitivity, quit and restart.
- Walking, running, crouching, jumping, collisions, stairs.
- Five furnished rooms with photographed surfaces and real furniture models, brick city outside. Doors, drawers, cupboards, wardrobe, curtains, fridge, oven and washing machine open and close. Lamps switch on and off. Five notes can be read.
- The way out: front door, nine floors of stairs, lobby, street. The street ends at barriers.
- Corner Market, Linden Pharmacy, seven cars (seats and boots) and flat 9B can be searched. Three locked rooms open by force: behind the market, behind the pharmacy, and the room of the caretaker. The key to 9B lies behind the letterbox of 9A.
- House No. 17 behind the west barrier: a staircase and two flats, one open and one to be forced. Opposite and beside it a launderette with running water, and a courtyard with a locked shed.
- North of both, an avenue with two side streets, a square and a park. In by the chained back gate of the courtyard, or from day 7 past the barrier. A supermarket with a store and a ramp can be searched, and so can a workshop behind a chained gate or a bolted roller door, with a workbench that works. House No. 4 by the park has a staircase and two flats, one open and one to be forced. The other houses are closed.
- A lift between all floors while there is electricity, a body to see when looking down, and suitcases and boxes that can be searched.
- Finite supplies outside, fewer on harder levels, slowly taken by others, also when dropped outside. Never at home, never where the player is, and 9B only after its door was opened.
- 34 kinds of items at home in 20 containers and on tables. Furniture shows exactly what it holds. Take, store, move, turn, split, drop, eat, drink.
- Climbing onto cars, luggage, crates and anything up to 1.5 m.
- Twelve places for clothes and gear, seen on the figure in the inventory and on the own body; five kinds of bags; a belt for tools with keys 1 to 6; eleven tools and weapons in the hand, in three classes. Weapons act on windows and doors; there is nobody to fight yet.
- Trust between the player and each person, and what the street says about the player. Clans and long stories come later.
- Pockets from the start, a backpack in the hall, a weight limit that slows walking and stops running. Food ages, more slowly in the fridge, and shows until which day it keeps. Tins, jerky and dried fruit never go bad.
- Jointed hands with real proportions animate every meal and drink, close around whatever is used, and swing while running. The view follows each step; this can be switched off. Two taps give water and refill bottles.
- Power stops on day 90, 60, 30 or 10 and water on day 100, 70, 40 or 10, by difficulty. Lamps, the alarm clock and the city windows go dark. A fridge stays cold 5 more hours, a freezer 36.
- Health, food, water, rest and breath. They fall with time, faster on harder levels and when running. Low needs warn, shorten breath and slow walking. No water kills in about 3 days, no food in about 8.
- Sleep in the bed for 1 to 12 hours: time really passes. Thirst or hunger can wake the player. Too tired: they fall asleep on the floor.
- Death screen with the cause and the time survived.
- Runs are saved in the browser and continue exactly where they stopped: person, items, cupboards, doors, lamps, clock, power and water. Leaving or closing the page saves.
- Continue, load and delete on the title screen. A damaged save shows a message and leaves the others alone.
- Death rules: Story loads any save, Survivor returns to the last waking, Harsh goes on as someone new who can find the body and its belongings, Still Alive deletes the save.
- Before a new run, a warning and three news reports (19:00, 23:10, 02:36) show how the outbreak got out of hand. It can be skipped at any moment.
- A new run opens in bed: darkness, a phone buzzing in your pocket, a voice behind the wall. E gets up at once. Then the hand takes the phone out.
- The phone stays in the pocket; P takes it out. If the player says they are coming, Nadia calls: the hand answers and holds the phone to the ear, and she says what to bring. The player can walk meanwhile, or hang up.
- Phone with missed calls, a city alert and messages from Nadia over the first five days. The first decision, stay or leave, is the answer to her. It is final, saved, and changes later messages and suggestions.
- The television is on from the start. Its broadcast changes on days 2, 3 and 6 and ends after day 9. Captions on screen. It can be switched off and goes dark with the power.
- One suggestion at a time shows a new player what to do next. It can be switched off in the pause menu.
- Recorded footsteps on wood, tiles and carpet. Sound for everything that opens, taps, meals, breath, heartbeat, wind, city, distant sirens, and a cough next door. Closed doors muffle. The city falls silent over the days. Four volumes in the pause menu and on the title screen.
- The menu has its own storm, room and music.
- One click moves items between bag and container, Shift takes the whole stack.
- Gauges, breath, state of the body and time can be hidden with H. Dangers still show.
- Weather for a whole year of 48 days, decided by the seed of the run: four seasons, length of day, temperature, rain, fog, wind, thunderstorms, snow and heat, with wet and snowy ground, puddles, footprints, lightning and sound.
- Warmth and wet clothes. Cold can kill, heat costs water and breath. The flat cools down once the power is gone. A barometer and the sky give forecasts that can be wrong.
- A fictional disease: hidden exposure through the air of places, a chance of infection, incubation, four stages, a turning point, recovery or death. Shown only as things a body feels, with false alarms by difficulty.
- Other people in the street and both shops: they walk, rest, search, cough, notice the player, ask for help, keep their distance, take what is given and leave again. Some carry the disease; distance, time and air decide the risk.
- Fourteen difficulty settings now act in the game and are shown to players: infected people, infection risk, recovery, symptoms, severe weather, warning before it, supplies you find, how fast others take supplies, freshness of food, speed of needs, and the days on which electricity and water stop.
- A sun and a moon that move, with shadows in the street, and three picture levels.
- Photographed skies that follow hour and weather, light the street and are mirrored in puddles.
- Fog banks, light shafts, smoke of fires, steam, things in the wind, motion blur with a switch.

## Partial
- Difficulty: the other settings wait for their systems and are shown in development builds only.
- A new survivor starts at the front door of the same apartment, although the district exists now.
- Lowering the difficulty during a run (game.md 30.3) has no menu yet.
- Painkillers, bandages, soap, candles, matches and batteries can be carried but not used yet.
- Spoiled food is refused; illness from it is not in the game yet. Neither are other illnesses, tests, medicine or masks: only care, fresh air and distance help.
- Dishes, pots, clothes on hangers and shoes are still scenery. The oven, washing machine, TV cupboard and first shoe cupboard hold no items.
- Staying or leaving changes messages and suggestions, not yet the world. Leaving the district is not possible yet.
- People never come into the stairwell, take nothing before the player's eyes, do not remember the player after they left, and cannot trade. Neighbours' doors and the back door of the market only answer.
- No light to carry yet: the stairwell is almost black at night once the power is gone.
- The news shows no presenter: the reporter speaks by telephone, because a drawn or generated face would look false.
- The news and Nadia are recordings of a computer voice (Kokoro). The other messages are text only. The phone is not an item: it cannot be dropped, and someone new after a death on Harsh has none.
- Weather: the only clothes are the ones worn, so there is nothing warmer to put on and no way to light a fire. Forecasts by radio and by other people, rain water, plants, and power cuts by storms are not in the game yet. Footprints are not saved, and there are none of others.
- Generator and radio come later.

## Known issues
- On the Intel GPU a full-resolution frame takes 12 to 21 ms by day and up to 27 ms with every lamp on, so the game lowers its resolution by itself. On the RTX 4060 a picture at 1902x984 takes about 6 ms on Beautiful, 144 a second on this screen.
- Smaller moving parts (drawers, cupboard doors) pass through the player. Room and fridge doors push the player.
- The first start after an update takes about 8 s while the graphics driver prepares; later starts take about 1.5 s.
- Code is public at https://github.com/saryXXX/Still-Alive. Every push to `main` that passes the checks replaces the online version.
