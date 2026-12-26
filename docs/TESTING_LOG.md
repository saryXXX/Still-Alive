# Testing log
## 2026-12-26, look rework
| Check | Result |
|---|---|
| Type check, production build, 38 unit tests | Pass |
| Same views before and after, day and night | Checked by eye in all five rooms and out of the window |
| Frame, 1800x1012, Intel UHD, by day | 12 to 21 ms (living room 33 ms before skipping lamps that are off) |
| Same at night with every lamp on | 11 to 27 ms |
| Start of a run | about 1.5 s; about 8 s the first time after an update |
| Download size | 10 MB of models and pictures |

Fixed on the way: suitcase blocking the hall when the bedroom door is open, hall light leaking into the kitchen corner, towel shadowing itself, pitch-black bathroom.

**Not tested:** real mouse look, the RTX 4060, sustained FPS in a visible window, Firefox, Safari.

## 2026-12-26, phases 3 and 4
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 38 of 38 pass |
| Movement | Same distance at 30, 60 and 144 FPS; no passing through walls at 13 angles; corners, stairs, tables, low ceilings |
| Apartment | Every room reachable; running in 8 directions from 5 places never leaves it; every opening thing opens and closes fully; a blocking door frees the player |
| Browser, simulated keys | Walk, run, crouch, use, read, close note, pause, resume, sensitivity, quit and restart: pass, no console errors |
| Memory after three runs | Stable: 77 geometries, 19 textures |
| Start of a run | about 1.6 s |
| Frame, 1800x1012, Intel UHD | 20 ms before tuning; 17 ms at 85% resolution, 20 ms while a door moves |

Fixed on the way: doors blocking each other in the hall, light leaking at wall corners, cups without an inside, a 6.5 s freeze when starting.

**Not tested:** real mouse look with a captured pointer (the test browser refuses it), sustained FPS in a visible window, the RTX 4060, Firefox, Safari.

## 2026-12-26, phases 1 and 2
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 19 of 19 pass: clock, loop at 30/60/144 FPS, events, day light, difficulty data and rules |
| Browser: title, new game, begin, pause, resume, quit to title | Pass, no console errors |
| Keyboard: Enter, arrow keys, Escape | Pass |
| Custom: a change selects Custom, undoing it restores the level | Pass |
| Death and saving rules stay consistent in the menu | Pass |
| Pausing stops the clock | Pass |
| Production build hides unfinished settings and Custom | Pass |
| 390x844 layout, new-game screen | Pass, no sideways scrolling |
| Render cost, 1800x1012, Intel UHD | median 3.5 ms, 95th percentile 6 ms, 3 draw calls |

**Not tested:** sustained FPS in a visible window (the test pane was hidden, which limits frames), the RTX 4060 (the browser used the Intel GPU), Firefox, Safari, real phones, reduced motion.
