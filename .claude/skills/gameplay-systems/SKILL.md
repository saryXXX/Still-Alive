---
name: gameplay-systems
description: Pattern for gameplay systems (inventory, needs, loot, crafting, AI) in STILL ALIVE. Use when creating or connecting a system.
---
# Shape of a system
- State is plain data that can be saved as JSON. No Three.js objects or functions inside it.
- `update(step)` changes state. It takes what it needs as arguments: clock, difficulty values, inputs.
- It announces changes through typed events in `GameEvents`. Systems do not reach into each other.
- Numbers come from `run.difficulty.values` and `src/balance/`.

# Difficulty settings
When a system starts using a setting in `src/balance/difficulty.ts`:
1. Test that every option changes the outcome in the right direction.
2. Only then change its status from `next` to `active`, which shows it to players.

# Items
- Every item instance has an id. Moving is one operation that removes and adds together, so items are never copied or lost.
- Loot is created once per world and never respawns.
- Rarity, quality and condition are separate values.
