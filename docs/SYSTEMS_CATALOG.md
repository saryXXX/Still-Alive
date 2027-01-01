# Systems
| System | Files | Status | Used by |
|---|---|---|---|
| Clothes, bags, belt, thing in the hand | `inventory/Belongings.ts`, `inventory/Store.ts`, `balance/items.ts` | Tested | run, needs, disease, inventory, saves |
| Clothes on the body, figure | `people/Outfit.ts`, `ui/Figure.ts` | Verified in browser | own body, inventory |
| Workbenches: building, packing up, setting up | `core/Run.ts` (`aimBench`, `benchFits`), `world/items/ItemViews.ts` (`furnish`), `world/items/Ghost.ts`, `world/items/folding.ts` | Tested, verified in browser | crafting, physics, hands |
| Making, repairing, wear of tools | `balance/crafting.ts`, `core/Workshop.ts`, `ui/CraftScreen.ts` | Tested, verified in browser | run, belongings |
| Candles, matches, candlelight | `inventory/Belongings.ts`, `world/flames.ts`, `world/torch.ts` | Tested, verified in browser | run, every material |
| Tools in the hand, torch beam | `world/meals/MealView.ts`, `world/torch.ts` | Verified in browser | game, every material |
| Trust | `balance/trust.ts`, `people/Person.ts`, `people/People.ts` | Tested | people, run screen, saves |
| Climbing | `player/PlayerController.ts`, `balance/movement.ts`, `world/district/car-tops.json` | Tested and verified in browser | run |
| Game loop | `core/GameLoop.ts` | Tested | everything |
| Game clock | `core/GameClock.ts`, `balance/time.ts` | Tested | day light; later needs, disease, climate |
| Events | `core/EventBus.ts` | Tested | hour, day and meal events; ageing of food |
| Difficulty | `balance/difficulty.ts` | Tested, supplies and freshness used | supplies; every later system |
| City backdrop and day light | `world/CityBackdrop.ts`, `world/dayLight.ts` | Verified in browser | title, apartment windows |
| Menu window, lamp and rain | `world/MenuRoom.ts` | Verified in browser | title, new game, load |
| Screens | `ui/`, `ui/icons.ts`, `ui/stepper.ts` | Verified in browser | title, new game, run, note, pause |
| Physics | `physics/Physics.ts` | Tested | player, doors, looking at things |
| Movement, jumping | `player/PlayerController.ts`, `balance/movement.ts` | Tested | run |
| Keyboard and mouse | `player/Input.ts` | Keys verified in browser, mouse capture not | game |
| Needs, breath, death | `player/Needs.ts`, `balance/needs.ts`, `ui/NeedsPanel.ts` | Tested and verified in browser | run, movement, inventory; later disease, saves |
| Saves | `save/RunState.ts` (format, checks, migrations), `save/SaveBook.ts` (rules), `save/browserFiles.ts` (IndexedDB), `Run.save`, `Run.from`, `ui/SavesScreen.ts` | Tested and verified in browser | everything that changes during a run |
| Death rules | `SaveBook.died`, `SaveBook.lastSleep`, `Run.succeed`, `Apartment.addBody` | Tested and verified in browser | needs, saves, difficulty |
| Sleep | `Run.sleep`, `Run.sleepOn`, `ui/SleepScreen.ts` | Tested and verified in browser | bed, exhaustion; later saves |
| Apartment | `world/apartment/` | Tested and verified in browser | run |
| Usable things | `world/apartment/interactables.ts` | Tested | apartment; later items and saves (stable ids) |
| Items and inventory | `balance/items.ts`, `inventory/` | Tested | run, item views, inventory screen; later needs, saves |
| Supplies | `world/apartment/supplies.ts`, `core/random.ts` | Tested | run |
| Items in 3D | `world/items/`, `Frame.shelf`, `Apartment.storage` | Tested and verified in browser | apartment, icons |
| Inventory screen | `ui/InventoryScreen.ts`, `ui/ItemIcons.ts` | Verified in browser | game |
| Body movement, steps | `player/Gait.ts`, values in `balance/movement.ts` | Tested and verified in browser | run, view, footstep sounds |
| Reaching hand, running arms | `world/meals/MealView.ts` (`reach`, `swing`), `touch` in `interactables.ts` | Tested and verified in browser | use key |
| City power and water | `core/Utilities.ts`, `balance/difficulty.ts`, `balance/time.ts` | Tested and verified in browser | lamps, taps, clock, fridge, city windows |
| Eating and drinking movements | `world/meals/` | Tested and verified in browser | inventory, taps |
| Hands | `world/meals/Hand.ts` (model, skin), `Fingers.ts` (their own movement), `holding.ts` (how a working hand is turned), `skeleton.ts` (joints), `grasps.ts` and `poses.json` (grips), `tools/pack-hand.mjs`, `tools/solve-hands.mjs` | Tested and verified in browser | every held thing, phone, reaching, running |
| News before a new run | `story/news.ts`, `world/news/`, `ui/NewsScreen.ts`, `audio/NewsSound.ts`, `balance/outbreak.ts` | Tested and verified in browser | game, city, voices |
| Sound of the menu | `audio/MenuAmbience.ts`, `flash` in `world/MenuRoom.ts` | Tested, measured, not yet listened to | title, settings |
| Volumes, hidden gauges | `ui/settings.ts`, `ui/SoundPanel.ts`, `ui/ConditionPanel.ts` | Tested and verified in browser | audio player, run screen, pause |
| Bounced light | `world/bounce.ts`, `tools/bake-light.js`, `tools/keep.mjs` | Tests, verified in browser | room light, places |
| Room light | `world/apartment/materials.ts`, `Apartment.relight` | Verified in browser | apartment |
| Models and soft shapes | `world/apartment/models.ts`, `shapes.ts`, `tools/` | Verified in browser | apartment, city |
| Automatic resolution | `core/AdaptiveResolution.ts` | Tested | game |
| Generated sounds | `audio/synth.ts`, `audio/generator.ts` | Tested, measured, not yet listened to | audio player |
| Recorded footsteps | `public/sound/steps.sound`, `audio/steps.json`, `tools/cut-steps.py`, `cutSteps` in `audio/AudioManager.ts` | Tested, measured, not yet listened to | `step` event of the run |
| Downloads and loading screen | `core/download.ts`, `ui/LoadingScreen.ts`, `tools/files.js`, `watchNews` and `build` in `core/Game.ts` | Tested | File sizes counted by the build |
| Audio player | `audio/AudioManager.ts`, `public/voice/`, `tools/record-voices.py` | Verified in browser by measuring | game, settings |
| What is heard where | `audio/Soundscape.ts`, `audio/hearing.ts`, `balance/ambience.ts` | Tested and measured in browser | run events, doors, power, days |
| Opening | `core/Opening.ts`, `Game.wakeFirst` | Tested and verified in browser | game |
| Story, messages, goals | `story/`, `ui/PhoneScreen.ts`, `world/meals/phone.ts` | Tested and verified in browser | run, saves, phone, television |
| City district | `world/district/` (`District`, `layout`, one file for each place, `cars`) | Tested and verified in browser | run, game |
| Light outside the flat | `world/district/light.ts`, `world/air.ts` | Verified in browser | district, city |
| Supplies outside, others who take them | `world/district/loot.ts`, `balance/district.ts` | Tested | run, clock, difficulty |
| Calendar and weather | `core/Weather.ts`, `balance/climate.ts` | Tested | run, light, needs, food, sound |
| Warmth, wet clothes, heat | `player/Needs.ts` (`weather`), `Run.air` | Tested | weather, gauges, saves |
| Forecasts | `story/forecast.ts`, `Barometer` in `interactables.ts`, `Run.watchSky` | Tested and verified in browser | weather, difficulty |
| Rain, snow, footprints, lightning | `world/Precipitation.ts` | Verified in browser | game, street light |
| Light through weather, wet and snowy ground | `world/dayLight.ts`, `world/air.ts`, `weathered` in `world/district/light.ts` | Tested (light), verified in browser | city, district |
| People in the district | `people/People.ts`, `people/Person.ts`, `people/Ways.ts`, `balance/people.ts` | Tested and verified in browser | run, physics, doors, disease, weather, inventory, saves |
| Bodies and movement of people | `people/bodies.ts`, `people/people.json`, `people/pose.ts`, `people/Crowd.ts`, `tools/pack-people.*` | Tested and verified in browser | materials of each place, people |
| Cars in the street | `world/district/cars.ts`, `cars.json`, `tools/pack-cars.mjs` | Tested and verified in browser | street |
| Credits | `ui/CreditsScreen.ts`, `en.credits` | Verified in browser | title |
| Disease in the city and its air | `core/Contagion.ts`, `balance/disease.ts` | Tested | run, doors, weather, saves |
| Illness of the player | `player/Illness.ts`, `burden` in `player/Needs.ts`, `Run.breathe`, `Run.feelIll` | Tested and verified in browser | needs, saves, texts, sound, sight |
| Picture levels | `core/quality.ts`, `Game.draw`, `core/AdaptiveResolution.ts` | Tested and verified in browser | settings, pause menu |
| Sun, moon and shadows outside | `world/sun.ts`, `world/air.ts` | Tested (path), verified in browser | clock, street, people |
| Photographed skies and their light | `world/skies.ts`, `tools/pack-skies.py` | Tested, verified in browser | clock, weather, street, city |
| Smoke, steam, halos, leaves, tape, cables, dust | `world/airborne.ts`, `balance/outbreak.ts` | Tested, verified in browser | clock, weather, street |
| Dark corners, edges, mood | `world/finish.ts` | Tested (mood), verified in browser | weather, day light |
| Quick drawing | `world/solid.ts`, `world/simplify.ts` | Tested and verified in browser | city, flat, district |

Planned systems and their order: `MILESTONE_1_PLAN.md`.
| Lift | `world/district/Lift.ts`, `balance/district.ts` | Tested and verified in browser | stairs, power, saves, player |
| Own body | `people/OwnBody.ts`, `bendLegs` in `people/pose.ts` | Tested (knees), verified in browser | player, steps, light of places |
| Shop fronts and house entrance | `world/district/fronts.ts`, `Shop.ts`, `Stairwell.ts` | Verified in browser | street, power |
| Kinds of houses | `world/facades.ts`, `world/CityBackdrop.ts` | Tested (balconies), verified in browser | city, menu, news |
| Breaking things open | `balance/weapons.ts`, `world/apartment/interactables.ts` (`CarDoor`, `Boot`, `Locked`, `barred`), `world/meals/strike.ts`, `world/meals/pry.ts` | Tested and verified in browser | run, cars, people |
| Props of the news | `world/news/props.ts`, `world/news/sets.ts` | Verified in browser | cars, people |
| Camping stove, small fire, cloudy water | `core/Kitchen.ts` (`heats`), `core/Run.ts` (`aimFire`, `mealSpot`), `inventory/Belongings.ts`, `world/items/campfire.ts`, `world/flames.ts`, `world/steam.ts` | Tested and verified in browser | cooking, weather, needs, saves |
| Recipes and food boxes | `core/Cookbook.ts`, `ui/BookScreen.ts`, `inventory/Belongings.ts` (`boxUp`), `world/district/loot.ts` (`stockPantry`) | Tested and verified in browser | cooking, saves, people |
| Cooking | `balance/cooking.ts`, `core/Kitchen.ts`, `world/apartment/Hob.ts`, `world/items/pot.ts`, `world/items/cooking.ts`, `ui/CookScreen.ts` | Tested and verified in browser | run, inventory, needs, city power and water, saves |
| World as data | `geo/` (areas, lines, ground, sectors, places), `balance/world.ts` | Tested | places of today use it; saves |
| Loading while walking | `stream/Streaming.ts`, `stream/Changes.ts` | Tested, measured in browser | sectors |
| Loading test (`?test=world`) | `worldtest/` | Tested and verified in browser. Not part of the game | world, loading, physics, player |
| House No. 17: staircase and two flats | `world/district/Stairs17.ts`, `Flat17.ts`, `Flat1A.ts`, `Flat2B.ts`, `layout.ts` (`SEVENTEEN`), `loot.ts` | Tested and verified in browser | west barrier, loot, saves, bounced light |
| Rooms that come and go | `world/rooms.ts`, `world/warm.ts`, `world/district/glimpse.ts` | Tested and verified in browser | district |
| Avenue and park | `world/district/Avenue.ts`, `Park.ts`, `northShell.ts`, `turned.ts`, `trees.ts`, `Street.ts` (gap), `Block.ts` (back gate), `interactables.ts` (`Chained`), `layout.ts` (`NORTH`, `PARK`, `BACK_GATE`), `loot.ts` (`stockNorth`), `people/Ways.ts` | Tested and verified in browser | courtyard, loading, people |
| Supermarket | `world/district/Supermarket.ts`, `Depot.ts`, `Place.ts` (racks), `District.ts` (what is drawn from where), `layout.ts` (`TILIA`, `DEPOT`), `loot.ts` (`stockTilia`), `balance/disease.ts` (air), `people/Ways.ts` | Tested and verified in browser | avenue, loot, people, disease, bounced light |
| House No. 4 | `world/district/Stairs4.ts`, `Flat4.ts`, `Flat11.ts`, `Flat22.ts`, `band.ts` (the strip of windows), `fronts.ts` (`portal`), `layout.ts` (`FOUR`, `BAND`), `loot.ts` (`stockFour`) | Tested and verified in browser | avenue, loot, locks, saves, air, bounced light |
| Workshop | `world/district/Garage.ts`, `Avenue.ts` (gate and yard), `interactables.ts` (`Roller`), `layout.ts` (`GARAGE`), `loot.ts` (`stockGarage`), `core/Workshop.ts` (the fixed bench) | Tested and verified in browser | avenue, crafting, loot, locks, bounced light |
| Launderette, courtyard and shed | `world/district/Launderette.ts`, `Shed.ts`, `Shop.ts`, `Block.ts` (gate), `blockShell.ts`, `layout.ts` (`LAUNDRY`, `YARD`, `SHED`), `loot.ts`, `interactables.ts` (`Padlocked`) | Tested and verified in browser | new street, loot, saves, people, bounced light |
| West barrier and cutting | `balance/barrier.ts`, `world/district/barrier.ts`, `world/apartment/interactables.ts` (`Wire`), `core/Run.ts`, `world/meals/clip.ts` | Tested and verified in browser | run, people, saves |
| New street | `world/district/Block.ts`, `blockShell.ts`, `fronts.ts`, `stream/BlockStream.ts`, `tools/pack-block.mjs` | Tested and verified in browser | district, loading, loot, people |
| Leaving out what is too far away | `world/distant.ts`, `balance/world.ts` (`FAR_AWAY`) | Tested, measured in browser | district |
