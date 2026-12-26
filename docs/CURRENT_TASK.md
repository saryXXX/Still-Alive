# Current task: the user tries phase 7, then phase 8
Status: phase 7 finished and tested on 2026-12-26, committed and online.

To see a later day in the development build: open `/?day=60`. The run starts on that day at 07:00, with food aged as if the days had passed.

## To judge while playing
- Quit, close the page, come back: is everything where it was?
- Die once on each level. Are the four rules clear on the death screen?
- Harsh: does finding the previous person under the blanket feel right?
- Are the numbers for a second chance right? They are in `src/balance/needs.ts` (`SECOND_CHANCE`, `SUCCESSOR`).

## Rules for later phases
- Anything new that changes during a run must be added to `RunState` and its checks, with a test. If old saves lack it, raise `SAVE_VERSION` and add a migration.
- Ids of containers and usable things are part of the save. Do not rename them without a migration.

## Phase 8, opening and sound (Planned, see MILESTONE_1_PLAN.md)
Start only when the user says so.
