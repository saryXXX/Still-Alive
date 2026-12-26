# Current task: the user tries phase 6, then phase 7
Status: phase 6 finished and tested on 2026-12-26, committed and online.

To see a later day in the development build: open `/?day=60`. The run starts on that day at 07:00, with food aged as if the days had passed.

## To judge while playing
- Do hunger, thirst and tiredness fall too fast or too slowly? Numbers are in `src/balance/needs.ts`.
- Is breath for running (14 s) right? Do the warnings come at the right moment?
- Is sleeping clear, and is the dark screen (about 5 s for a full night) too long?
- Are the four gauges readable without being in the way?

## Phase 7, saving (Planned, see MILESTONE_1_PLAN.md)
- **Must hold:** player, `Needs`, `Belongings`, doors, clock, `Run.startedAt`, city cuts, difficulty, seed.
- **Replaces:** `en.noSavesYet` on the new-game and death screens, once each death rule works.
- **Start only** when the user says so.
