# Project state
Updated 2026-12-26

- **Milestone:** 1, playable survival prototype
- **Phases done:** 1 foundation, 2 difficulty core, 3 movement, 4 apartment and look rework, 5 items and inventory, plus eating animations, taps, power and water cuts, expiry dates, 6 needs, sleep and death, 7 saving and death rules
- **Now:** the user tries phase 7
- **Next:** phase 8, opening and sound, only when the user says so

## Works
- Title, difficulty choice, game clock, day and night light, pause with mouse sensitivity, quit and restart.
- Walking, running, crouching, collisions, stairs (stairs tested in code only, the apartment has none).
- Five furnished rooms with photographed surfaces and real furniture models, brick city outside. Doors, drawers, cupboards, wardrobe, curtains, fridge, oven and washing machine open and close. Lamps switch on and off. Five notes can be read.
- 34 kinds of items in 20 containers and on tables. Furniture shows exactly what it holds. Take, store, move, turn, split, drop, eat, drink.
- Pockets from the start, a backpack in the hall, a weight limit that slows walking and stops running. Food ages, more slowly in the fridge, and shows until which day it keeps. Tins, jerky and dried fruit never go bad.
- Hands animate every meal and drink. Two taps give water and refill bottles.
- Power stops on day 90, 60, 30 or 10 and water on day 100, 70, 40 or 10, by difficulty. Lamps, the alarm clock and the city windows go dark. A fridge stays cold 5 more hours, a freezer 36.
- Health, food, water, rest and breath. They fall with time, faster on harder levels and when running. Low needs warn, shorten breath and slow walking. No water kills in about 3 days, no food in about 8.
- Sleep in the bed for 1 to 12 hours: time really passes. Thirst or hunger can wake the player. Too tired: they fall asleep on the floor.
- Death screen with the cause and the time survived.
- Runs are saved in the browser and continue exactly where they stopped: person, items, cupboards, doors, lamps, clock, power and water. Leaving or closing the page saves.
- Continue, load and delete on the title screen. A damaged save shows a message and leaves the others alone.
- Death rules: Story loads any save, Survivor returns to the last waking, Harsh goes on as someone new who can find the body and its belongings, Still Alive deletes the save.
- Seven difficulty settings now act in the game and are shown to players: supplies you find, freshness of food, speed of needs, and the days on which electricity and water stop.

## Partial
- Difficulty: the other settings wait for their systems and are shown in development builds only.
- A new survivor starts at the front door of the same apartment, because no other place exists yet.
- Lowering the difficulty during a run (game.md 30.3) has no menu yet.
- Painkillers, bandages, soap, candles, matches and batteries can be carried but not used yet.
- Spoiled food is refused; illness from it comes with diseases.
- Dishes, pots, clothes on hangers and shoes are still scenery. The oven, washing machine, TV cupboard and first shoe cupboard hold no items.
- The television is off until phase 8. The front door only answers until phase 9.
- No sound until phase 8.

## Known issues
- On the Intel GPU a full-resolution frame takes 12 to 21 ms by day and up to 27 ms with every lamp on, so the game lowers its resolution by itself. Not measured on the RTX 4060.
- Smaller moving parts (drawers, cupboard doors) pass through the player. Room and fridge doors push the player.
- The first start after an update takes about 8 s while the graphics driver prepares; later starts take about 1.5 s.
- Code is public at https://github.com/saryXXX/Still-Alive. Every push to `main` that passes the checks replaces the online version.
