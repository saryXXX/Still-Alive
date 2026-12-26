# Current task: the user tries eating, taps, power cuts and expiry dates, then phase 6
Status: finished and tested on 2026-12-26, committed and online.

To see a later day in the development build: open `/?day=60`. The run starts on that day at 07:00, with food aged as if the days had passed.

## To judge while playing
- Do the hands look right, and are the movements too slow or too fast (about 3 to 4 seconds)?
- One day lasts 60 real minutes, so day 60 is 59 hours of play. Shorter days, or sleep that skips time (phase 7), or earlier cuts?
- Is it clear where to find things, and is Tab on a cupboard natural?
- Are 14 kg comfortable and 28 kg at most right? Is there too much or too little food?

## Phase 6, needs (Planned, see MILESTONE_1_PLAN.md)
- **Builds on:** `Run.today`, the `player:meal` event and `Belongings.consume`.
- **Start only** when the user says so.
