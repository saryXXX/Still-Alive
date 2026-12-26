# Project state
Updated 2026-12-26

- **Milestone:** 1, playable survival prototype
- **Phases done:** 1 foundation, 2 difficulty core, 3 movement, 4 apartment
- **Now:** look rework done, waiting for the user's opinion and playtest A
- **Next:** phase 5, items and inventory

## Works
- Title, difficulty choice, game clock, day and night light, pause with mouse sensitivity, quit and restart.
- Walking, running, crouching, collisions, stairs (stairs tested in code only, the apartment has none).
- Five furnished rooms with photographed surfaces and real furniture models, brick city outside. Doors, drawers, cupboards, wardrobe, curtains, fridge, oven and washing machine open and close. Lamps switch on and off. Five notes can be read.

## Partial
- Difficulty: rules are tested, but no gameplay system uses the values yet. Shown in development builds only.
- Things inside cupboards are scenery. They cannot be taken until phase 5.
- The television is off until phase 8. The front door only answers until phase 9.
- No sound until phase 8. Nothing is saved until phase 7.

## Known issues
- On the Intel GPU a full-resolution frame takes 12 to 21 ms by day and up to 27 ms with every lamp on, so the game lowers its resolution by itself. Not measured on the RTX 4060.
- Smaller moving parts (drawers, cupboard doors) pass through the player. Room and fridge doors push the player.
- The first start after an update takes about 8 s while the graphics driver prepares; later starts take about 1.5 s.
- Git history is local only. No remote, nothing uploaded.
