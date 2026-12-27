# Current task: playtest C
Status: 0.17.2 is online with the fixes from the first playtest of 0.17.0 (vanishing furniture, doors, stairs, key to 9B) and a new stairwell. Still open from that playtest: cars that look real, people and their animations.
Found for both, free, waiting for the user's yes to download: OpenX Assets (github.com/vevalabs/openx-assets, unbranded "generic" cars, MPL-2.0 and CC-BY-4.0) and Microsoft Rocketbox (github.com/microsoft/Microsoft-Rocketbox, people and captured movement, MIT).
After that: bounced light in rooms (rest of G2, begun, kept in a git stash named "room light in progress"), then G3, which needs downloads: show the list and sizes first.

To see a later day in the development build: open `/?day=60`. The run starts on that day at 07:00, with food aged as if the days had passed.

## To judge while playing (start a new game, with headphones if possible)
- Which chip does the pause menu name, and is the picture smooth on each level?
- Is the street beautiful at about 8:00, 17:00 and 19:00? Do shadows look right, also while time passes?
- Are the corners of the rooms too dark on Balanced or Beautiful?
- Do the people look and behave like people? Are they unsettling without being monsters? Too many or too few?
- Is asking for help touching or annoying? Do their voices sound real?
- Is it clear enough that something is wrong with the body, without being told what?
- Is the disease frightening but fair? Does looking after yourself feel worth it?
- Does the weather look and sound real? Is a storm frightening enough, and is it too dark outside at night?
- Is the cold fair? Does the power cut make winter hard, but not hopeless?
- Does the barometer help? Did you find it?
- Is it clear that the front door opens now, and how to find the key to 9B?
- Do the stairs feel too long? Nine floors take about a minute each way.
- Is there too much or too little to find in the market, the pharmacy and the cars?
- Does the street feel like the same city as from the window?
- Does the game stay smooth in the street on the RTX 4060? It was not measured there.
- Does walking feel natural, or does the view move too much? The pause menu can switch it off.
- Does the reaching hand help, or does it get in the way?
- Is walking smooth now, and do the footsteps sound real and not too loud?
- Do the hands look and move like real ones?
- Does the news before waking up (77 seconds) pull you in, or is it too long?
- Is the menu music quiet enough, and does the storm sound real?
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
- Numbers of the outbreak live in `src/balance/outbreak.ts`. A test compares them with the spoken news.
- A new thing to hold needs a grip in `src/world/meals/grasps.ts`; then run `node tools/solve-hands.mjs <name>`. A test checks that fingers touch it and do not sink in.
- Never imitate real emergency alert tones.

- Every place outside belongs to `world/district/layout.ts` (`districtAt`). A new place needs its box there, its links in `audio/hearing.ts` and its visibility in `District.look`.
- Stop and restart the dev server after adding files to `public/`: the list of files is made when it starts.

- Weather is never saved: it must follow from seed and time alone (`core/Weather.ts`). Changing `balance/climate.ts` changes the weather of running saves.
- Anything lit outdoors gets rain and snow through `weathered` in `world/district/light.ts`. A new house needs its walls in `Precipitation.ts` (`covered`), or it rains inside.

- Everything about the disease is hidden. No text, sound or gauge may say that the player was exposed or infected. `tests/disease.test.ts` checks the words.
- Dice of the illness are part of the save (`dice`). Do not use `Math.random` in `player/Illness.ts` or `core/Contagion.ts`.
- What a person is like (`traitsOf`) follows from seed and number and is not saved. Changing it changes the people in running saves.
- People may only stand where `people/Ways.ts` found room. It tries the real collision shapes, so a new obstacle in the street needs one. Bodies: `figure.ts` uses the joints of `JOINTS`, and `pose.ts` turns them.
- A new thing in the street or on a house casts a shadow only on layer `CASTS` (`world/sun.ts`). New materials with holes, glass or stickers must say so (`alphaTest`, `transparent`, `polygonOffset`), or `world/solid.ts` hides what is behind them.
- A picture level may never change what can be seen. Compare fog and night on all three after changes.
- `world/skies.ts` decides which sky photo is seen. Photos bring clouds and colours only; how bright it is belongs to `dayLight.ts`. Never test shared uniforms through a second `import()` in the browser: after an edit it is another copy. Use `game.backdrop.uniforms`.
