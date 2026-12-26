# Current task: playtest A, then phase 5
Status: waiting for the user's feedback on movement, touch and look.

## Phase 5, items and inventory (Planned)
- **Build:** item data, grid inventory, weight limit, containers, take, drop, eat, drink, inspect.
- **Files:** new `src/inventory/`, `src/balance/items.ts`, `src/ui/InventoryScreen.ts`; containers attach to the `Openable` ids in `world/apartment/`.
- **Depends on:** interaction and openable containers (done).
- **Done when:** loot is finite, moving items never copies or loses them, and the scenery food in the kitchen becomes real items.
- **Tests:** moves between every pair of places, full grid, overweight, partial stacks, difficulty multipliers for loot and condition.
