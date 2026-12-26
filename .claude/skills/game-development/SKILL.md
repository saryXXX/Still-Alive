---
name: game-development
description: How features are planned and built in STILL ALIVE. Use when starting a phase, adding a system, or deciding where code belongs.
---
# Building a feature
1. Find its phase in `docs/MILESTONE_1_PLAN.md` and write its acceptance criteria in `docs/CURRENT_TASK.md`.
2. Write the rules as plain TypeScript with no Three.js or DOM imports, and test them.
3. Connect it: `Run` owns state and updates it, `world/` draws it, `ui/` shows it.
4. Try it in the browser, then follow `project-continuity`.

# Where code goes
| Folder | Holds | May import |
|---|---|---|
| `core/` | Loop, clock, events, run | everything (only `Game.ts` connects it all) |
| `balance/` | Numbers and difficulty | nothing |
| `world/` | 3D scenes | `balance/`, `core/` types |
| `ui/` | Screens and HUD | `balance/`, `i18n/`, `core/` types |
| `i18n/` | All player-facing text | types only |

New system folders (`survival/`, `inventory/`, `player/`, `save/`) are added with their first working code, not before.

# Standards
- Finish one system before starting the next.
- A class needs a clear owner and a clear end: remove listeners, dispose GPU resources.
- Fun and stability come before feature count.
