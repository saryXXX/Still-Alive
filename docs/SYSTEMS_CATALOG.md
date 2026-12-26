# Systems
| System | Files | Status | Used by |
|---|---|---|---|
| Game loop | `core/GameLoop.ts` | Tested | everything |
| Game clock | `core/GameClock.ts`, `balance/time.ts` | Tested | day light; later needs, disease, climate |
| Events | `core/EventBus.ts` | Tested | hour and day events, no listeners yet |
| Difficulty | `balance/difficulty.ts` | Tested, not used by gameplay yet | every later system |
| City backdrop and day light | `world/CityBackdrop.ts`, `world/dayLight.ts` | Verified in browser | title, apartment windows |
| Screens | `ui/` | Verified in browser | title, new game, run, note, pause |
| Physics | `physics/Physics.ts` | Tested | player, doors, looking at things |
| Movement | `player/PlayerController.ts`, `balance/movement.ts` | Tested | run |
| Keyboard and mouse | `player/Input.ts` | Keys verified in browser, mouse capture not | game |
| Apartment | `world/apartment/` | Tested and verified in browser | run |
| Usable things | `world/apartment/interactables.ts` | Tested | apartment; later items and saves (stable ids) |
| Room light | `world/apartment/materials.ts`, `Apartment.relight` | Verified in browser | apartment |
| Models and soft shapes | `world/apartment/models.ts`, `shapes.ts`, `tools/` | Verified in browser | apartment, city |
| Automatic resolution | `core/AdaptiveResolution.ts` | Tested | game |

Planned systems and their order: `MILESTONE_1_PLAN.md`.
