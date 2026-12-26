# Testing log
## 2026-12-26, new menus
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 180 of 180 pass with 6 workers. With one per core, 2 ran out of time |
| Browser: title, difficulty, arrows, arrow keys, locked choices, load list, continue, pause, quit to title | Pass, no errors |
| Difficulty screen fits without scrolling at 1366 x 700, 1440 x 810 and 1920 x 935 | Pass |
| Drawing one menu picture at 1800 x 1012 | 5.2 ms, before 2.6 ms |

**Not tested:** reduced motion in a real browser, Firefox, Safari, slower computers.

## 2026-12-26, real voices and Nadia's call
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 180 of 180 pass |
| Recordings | All 29 exist, words equal the captions, length fits. Pronunciation signs read through, 5 corrected |
| Browser: wake up, phone out of the pocket, answer "coming", ringing, answering, call to the end, list arrives | Pass, no errors |
| Browser, measured above 250 Hz | News -20 dB in its room and -32 dB in the bedroom, Nadia -20 dB (both lowered by about 2 dB afterwards) |

**Not tested:** the recordings were not listened to by Claude. The game was stepped by hand because the window was covered, so smoothness was not judged.

## 2026-12-26, phase 8
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 172 of 172 pass, 60 new |
| All 36 sounds, every version | Finite, within limits, no click at either end, loops close without a jump |
| Opening | No jump of the camera, ends exactly where the player stands, phone in view |
| Goals | A whole first morning for staying, and packing for leaving, in the real order and out of order |
| Saves | Story round trip; a version 0.7 save opens without the introduction |
| Browser: new game, phone, answer, television, pause, volume, power cut, quit | Pass, no console errors |
| Browser, measured above 250 Hz | Television -22 dB in its room, -40 dB in the bedroom behind two doors; silent when paused and after quitting |

Fixed on the way: the city was as loud as the television and covered its voice.

**Not tested:** nobody has listened to the sounds yet, they were only measured. The spoken English broadcast (this computer has only French voices), headphones and spatial hearing, reduced motion in a real browser, Firefox, Safari, the RTX 4060, and a player who has never seen the game.

## 2026-12-26, dark window walls
The wall around a window got too little light bounced back from the room, and a closed curtain gave the room almost none.
Bedroom wall in the picture (green, 0 to 255): 07:00 curtains closed 9 to 29, noon closed 17 to 45, noon open 66 to 92. Lamp at night unchanged (100, 99). Living room and kitchen looked at by eye.

## 2026-12-26, phase 7
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 112 of 112 pass, 20 new |
| Save and load | Equal in every value, and both runs stay equal through the next 6 hours of sleep |
| Damaged saves | 20 kinds of damage refused with a reason; a newer version says so |
| Death rules | Each of the four, with several runs side by side, a late write and a custom difficulty |
| Next survivor | No item lost or copied, body on free floor and in reach in 5 places, survives a reload |
| Browser: leave the page, close the tab, reload | Continues where it stopped |
| Browser: all four deaths, search the body, take its backpack | Pass |
| Browser: damaged save and unreadable record | Message shown, other saves still listed |

Fixed on the way: closing the page did not save, because the browser dropped a write that was still open.

**Not tested:** a full disk or private mode in a real browser (only simulated), a crash of the computer, two tabs playing the same run at once, Firefox, Safari, the RTX 4060, several days played by hand.

## 2026-12-26, phase 6
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 92 of 92 pass, 21 new |
| Every door, drawer and flap moved through its full swing | None enters a wall or other furniture (8 did before the fix) |
| 30 days of eating, drinking and sleeping, on every level | Survived with full health, 10 hours of sleep or fewer a night |
| Food in the cupboards, 40 random homes for each level | Falls from level to level, lasts more than 1.5 days on Still Alive |
| Browser: warnings, drinking raises water, sleep, waking early, collapse, death, new run | Pass, no console errors |

**Not tested:** a real multi-day playthrough by hand, real mouse capture, reduced motion, Firefox, Safari, RTX 4060.

## 2026-12-26, eating, taps, cuts, expiry
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 71 of 71 pass |
| Cuts | Exact day on all four levels, once, for good; lamps, taps, clock, city windows and cooling follow |
| Expiry | The shown time matches hour by hour ageing in room, fridge and freezer, before and after a cut; tins, jerky, dried fruit still good after a year |
| Meals | Every edible item has a movement of 2 to 5 seconds and uses exactly one portion, also when pressed twice; every bite leaves one solid piece |
| Browser | Drinking milk from the open fridge, kitchen and bathroom tap, filling a bottle, evening power cut with its message, dry tap, expiry texts: no console errors |
| Start of a run | 1.6 s after pressing Start (21 s before moving the sculpting to background threads); shapes ready 3.4 s after opening the page |
| Frame with hands, 808x842, Intel UHD | 13 to 16 ms, no stutter on the first bite |

Fixed on the way: bottle neck cut off near the eyes, crumbs floating after a bite, the item staying on the shelf while in the hand.

**Not tested:** playing in the user's own browser with a captured mouse, the RTX 4060, the reduced-motion setting, Firefox, Safari.

## 2026-12-26, phase 5
| Check | Result |
|---|---|
| Type check, production build | Pass |
| Unit tests | 62 of 62 pass |
| Moving items | Every pair of places, full grid, overweight, partial stacks, turning, shelf edges; 6000 random moves lose or copy nothing |
| Supplies | Fit for 100 seeds on every level; average of 40 seeds falls with each level; never come back in 20 days |
| Browser: drag, double-click, drink, turn, refuse, drop outside, take with E, close | Pass, no console errors |
| Layout | 1440x810, and 646 px wide without scrolling |
| Two restarts | Stable: 143 and 144 geometries, 162 textures |
| Frame, 807x842, Intel UHD, by day | kitchen 14 ms, living room 13 ms (95th percentile 18 and 16) |

Fixed on the way: things put down inside an open fridge were not cooled, the back of a fridge shelf was not recognised, an inventory too tall for a narrow window.

**Not tested:** real mouse look with a captured pointer, the RTX 4060, Firefox, Safari, long play for balance.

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
