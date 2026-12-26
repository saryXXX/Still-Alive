# Milestone 1: playable survival prototype

Status: approved 2026-12-26. Phases 1 to 8 done, playtest B and phase 9 wait for the user. Current state: PROJECT_STATE.md.
Source: game.md sections 24, 30 and 31. Each phase ends with a build that launches, tests that ran,
and updated project notes (game.md section 25.2). A phase starts only when the one before it is verified.

## Phases

### 1. Foundation
- Build: Vite + TypeScript + Three.js project, game loop, event bus, game clock, CLAUDE.md, project notes, and the project skills, each with real content.
- Done when: the project launches locally with no console errors, and type check and unit tests run.

### 2. Difficulty and balance core
- Build: the four difficulty profiles plus Custom, the shared balance file, and the new-game screen (game.md section 30).
- Done when: tests confirm every profile loads and each value is valid. Settings for unbuilt systems stay out of the menu.

### 3. First-person movement
- Build: look, walk, run, crouch, collision, stairs, interaction prompt, pause menu, mouse sensitivity.
- Done when: the player cannot pass through walls or get stuck in a grey test room at a steady 60 FPS.

### 4. The apartment
- Build: bedroom, living room, kitchen, bathroom, hallway. Furniture, lighting, doors, drawers, fridge, readable notes.
- Done when: every door and container opens and closes, and the rooms look finished, not like a test level.
- USER PLAYTEST A: does moving around and touching things feel good?

### 5. Items and inventory
- Build: item data, grid inventory, weight limit, containers, take, drop, eat, drink, inspect.
- Done when: loot is finite, and moving items never duplicates or loses them (unit tested).

### 6. Survival needs and HUD
- Build: health, hunger, thirst, stamina, fatigue, sleep, death, day/night cycle, HUD.
- Done when: neglect has consequences, sleep advances time, and all rates come from the difficulty profile.

### 7. Saving
- Build: death and saving rules for each difficulty, versioned saves in IndexedDB: player, inventory, containers, doors, dropped items, clock.
- Done when: a reload restores the exact state, and a damaged save shows an error instead of crashing. Each death rule is tested.

### 8. Opening
- Build: waking up, phone with missed calls, TV emergency broadcast, light tutorial, first choice (stay or leave), sound.
- Done when: a new player understands what to do without outside help.
- USER PLAYTEST B: does the opening pull you in, and are the needs fair?

### 9. City district
- Build: stairwell, one street block, small grocery store, pharmacy, one other apartment, abandoned cars, notices, location-based loot scaled by difficulty, loot slowly taken by others.
- Done when: the player can leave, scavenge, return and reload with everything preserved, at 60 FPS on the RTX 4060.

### 10. Weather and seasons
- Build: calendar, four seasons, daylight length, temperature, clear, rain, fog, wind, storm, snow and heat, wet clothing, simple forecasts (game.md section 31).
- Done when: a simulated year (tested) gives believable seasons, weather survives a reload, and the street stays at 60 FPS in a storm.

### 11. Disease
- Build: hidden exposure, infection chance, incubation, symptom stages 0 to 4, ventilation, coughing, ambiguous symptoms, climate and difficulty effects.
- Done when: simulated runs (unit tested) show exposure is not automatic infection, symptoms are delayed, and no diagnosis is revealed.

### 12. Infected people
- Build: a few human NPCs who wander, rest, cough, notice the player and ask for help. No zombie behaviour.
- Done when: they navigate without getting stuck, and distance, time and airflow change the risk.

### 13. Balance, polish and full test
- Build: tuning, performance pass, bug fixes, honest list of what works, partly works, and is missing.
- Done when: the whole loop runs start to finish: wake, scavenge, risk exposure, return, sleep, save, reload.
- USER PLAYTEST C: is it fun enough to build Milestone 2 on?

## Proposed defaults
| Decision | Proposal | Reason |
|---|---|---|
| Day length | 1 game day = 60 real minutes, adjustable | Time for one trip outside per day |
| Difficulty | Four levels plus Custom, Survivor as default | Each player chooses what death means |
| Seasons | 12 game days each, starting in early autumn | First winter arrives after about 12 hours of play |
| City | Fictional and unnamed | Freedom to design; no real place portrayed |
| Language | English first, text kept in separate files | French can be added without code changes |
| Physics | Rapier (free, open source) | Handles walking now and vehicles in Milestone 9 |
| Assets | CC0 models, textures and sounds, recorded in ASSET_CATALOG.md | Free, no attribution problems |

## Not in Milestone 1
Farming and clans: their climate and difficulty rules are designed (game.md 31.8) but built with those systems.
Base building, crafting, recruiting, factions, vehicles, skills, rarity tiers, weapons, other illnesses, map and journal screens.

## Main risks
- Human characters: hardest to make convincing with free assets. Tested early in phase 12, with masks, hoods and distance helping.
- Visual consistency: free models come in mixed styles. One realistic style, shared lighting and colour treatment.
- Performance: the street is the heaviest scene. Measured in phases 9 and 10, not left to the end.
