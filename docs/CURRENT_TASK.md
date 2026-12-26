# Current task: playtest B
Status: phase 8 finished and tested on 2026-12-26, version 0.8.0, committed and online.

To see a later day in the development build: open `/?day=60`. The run starts on that day at 07:00, with food aged as if the days had passed.

## To judge while playing (start a new game, with headphones if possible)
- Does the opening pull you in? Is it too long or too dark?
- Did you always know what to do next without outside help?
- Are hunger, thirst and tiredness fair?
- Do the news reader and Nadia sound real enough? Is any word wrong?
- Does any sound seem wrong, too loud or too quiet? Nobody has listened to them yet, they were only measured.

## Rules for later phases
- Anything new that changes during a run must be added to `RunState` and its checks, with a test. If old saves lack it, raise `SAVE_VERSION` and add a migration.
- Ids of containers and usable things are part of the save. Do not rename them without a migration.
- Sounds go through the run's `sound` event with a place in apartment coordinates. `Soundscape` decides what is heard.
- Every spoken line needs a recording. After changing the news or the call in `src/i18n/en.ts`, run `tools/record-voices.py`. A test compares words and recordings.
- Never imitate real emergency alert tones.

## Phase 9, city district (Planned, see MILESTONE_1_PLAN.md)
Start only when the user says so.
