# Current task: judge the new look and playtest A, then phase 5
Status: look rework finished on 2026-12-26, not committed. Waiting for the user's feedback on look, movement and touch.

## Phase 5, items and inventory (Planned)
- **Build:** item data, grid inventory, weight limit, containers, take, drop, eat, drink, inspect.
- **Files:** new `src/inventory/`, `src/balance/items.ts`, `src/ui/InventoryScreen.ts`; containers attach to the `Openable` ids in `world/apartment/`.
- **Depends on:** interaction and openable containers (done).
- **Done when:** loot is finite, moving items never copies or loses them, and the scenery food in the kitchen becomes real items.
- **Tests:** moves between every pair of places, full grid, overweight, partial stacks, difficulty multipliers for loot and condition.
