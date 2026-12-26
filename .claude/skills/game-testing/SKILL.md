---
name: game-testing
description: How to verify STILL ALIVE before calling anything done. Use after any change and at the end of each phase.
---
1. Run `npm run typecheck`, `npm test` and `npx vite build` together.
2. Start `npm run dev` and use the changed feature as a player would, with keyboard and mouse.
3. Check: no console errors, pausing stops time, resizing works, Escape works, keyboard focus is visible.
4. Take a screenshot and look at it. For lighting changes, check morning, noon, evening and midnight.
5. Rendering changes: record frame time and draw calls (see `threejs-development`).
6. Record results in `docs/TESTING_LOG.md`, including what was not tested.

Test rules, not wiring: item moves, need rates, disease odds, save and load, difficulty limits.
A bug fix gets a test that failed before the fix. Never weaken a test to make it pass.
