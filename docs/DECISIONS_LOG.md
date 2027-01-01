# Decisions
| Date | Decision | Why | Alternatives |
|---|---|---|---|
| 2026-12-28 | A pile of packets has at most one open one, and is as old as its oldest | Nothing is made or lost by moving things, and age cannot be cheated | Averages; joining two open packets |
| 2026-12-28 | Only the estate has a tailgate of its own in `cars.mesh` (`GATE` in tools/pack-cars.mjs) | It is the only locked boot; every other car stays one piece | All cars in moving parts |
| 2026-12-28 | Small things and tins stack to 10; nothing that ages or has portions left stacks | The user asked for it; each opened bottle or older apple keeps its own state | Averages for a whole stack |
| 2026-12-28 | The belt is a store of its own, and only things on it can be in the hand | The user wants tools apart from the bags; one rule for keys, wheel and menu | A free hand place for anything |
| 2026-12-28 | Clothes colour and thicken the body model by part instead of being models of their own | No downloads, follows every movement, works for each combination | Clothing models |
| 2026-12-28 | The torch beam is worked out by every surface and is no lamp of the scene | A new lamp would make every material be built again, which stops the picture | A spotlight |
| 2026-12-28 | Armour only warms and says so nowhere else | Nobody attacks yet; no promise without an effect | Showing a protection value already |
| 2026-12-28 | Trust belongs to each person, and a share of every change to the street | Leads to clans later without a second system | One value for all |
| 2026-12-27 | Bounced light is worked out once for each window and lamp alone, and added up while playing | Real bounces, still right for every hour, door, curtain and lamp, for 0.37 MB | One fixed light map; bounces while playing (too slow for the Intel chip) |
| 2026-12-26 | Four difficulty levels plus Custom, Survivor as default | Players choose what death means | One fixed death rule |
| 2026-12-26 | Options are ordered easiest to hardest, saves store the option index | One rule decides whether a change is "easier"; numbers can be retuned without breaking saves | Storing raw numbers |
| 2026-12-26 | Death rule limits saving rules | Free saving would cancel out any death worse than a reload | Independent settings |
| 2026-12-26 | Unfinished settings are visible in development builds only, and labelled | The user can review them, players never see fake options | Hiding them completely |
| 2026-12-26 | Fixed 60 Hz simulation, separate rendering | Same gameplay at any frame rate | Variable step |
| 2026-12-26 | Interface in plain TypeScript and CSS | Few screens, no extra dependency | React |
| 2026-12-26 | Bahnschrift (included with Windows) with fallbacks | Road-sign character, nothing to download | Bundled web font |
| 2026-12-26 | Hiding the tab pauses the run | The player must not die while away | Keep running |
| 2026-12-26 | Apartment and its surfaces are made in code | No downloads to approve, one consistent style, small and fast | Free 3D models, still possible later |
| 2026-12-26 | Two collider layers: simple boxes for walking, detailed ones for hands | Smooth walking, and hands can reach inside cupboards | One layer for both |
| 2026-12-26 | Room doors swing away from the player, push them, and swing back when blocked | Nobody gets trapped | Doors that stop or pass through |
| 2026-12-26 | Own formula for daylight and bounced light, real shadows for lamps and sky | Soft indoor light without baking | Baked light maps |
| 2026-12-26 | Movement uses key positions, and shows the letters of the player's keyboard | Works on AZERTY and QWERTY | Fixed WASD letters |
| 2026-12-26 | Movement tested in code-built rooms, no separate grey test level | Repeatable, runs with every change | Visible test level |
| 2026-12-26 | 35 free CC0 models and surfaces added (user approved). Replaces "everything made in code" | Real shapes and surfaces look far better | Code only |
| 2026-12-26 | Models are packed into one small file of our own format | 160 MB becomes 10 MB, no loader needed in the game | Shipping the original files |
| 2026-12-26 | Bed, sofa, fridge, cupboards and clothes stay made in code | They must open, or no free model fitted | More downloads |
| 2026-12-26 | City walls are flat pictures drawn once from a detailed building kit | Brick and window frames on every building at almost no cost | Real geometry for each building |
| 2026-12-26 | Lamps that are off are skipped in the shader | They cost almost half of each frame | Fewer lamps |
| 2026-12-26 | Every item is in one place, and only `Belongings` moves it | Nothing can be copied or lost, and saving is simple | Each container handling its own items |
| 2026-12-26 | Furniture shows its real contents in 3D, and icons are pictures of the same objects | What you see is what there is | Drawn icons, hidden contents |
| 2026-12-26 | Difficulty removes an exact share of the optional supplies; essentials always stay | Bad luck cannot make a level unfair | A chance for each item |
| 2026-12-26 | Opened or ageing items never stack | Their portions and age would get mixed | Averages |
| 2026-12-26 | Spoiled food is refused for now | Eating it without illness would be a fake risk | No spoiling yet |
| 2026-12-26 | The model file is `models.mesh`, never `.bin` | Download managers (IDM on the user's PC) take `.bin` files and the game gets nothing | Asking players to change IDM |
| 2026-12-26 | Power stops on day 90/60/30/10 at 20:00, water on day 100/70/40/10 at 22:00 (days set by the user) | Evening makes the dark felt at once; on Still alive power goes first, water two hours later | Cuts at midnight |
| 2026-12-26 | Fridge stays cold 5 h and freezer 36 h after the cut | Close to reality, gives time to eat the best first | Warm at once |
| 2026-12-26 | Hands and bitten food are sculpted in code, in two background threads during the title screen | Fits every item, bites really remove food, no download, no waiting | Free hand model, baked file |
| 2026-12-26 | Hands are drawn after the room | They never sink into walls or worktops | Same pass |
| 2026-12-26 | The portion is used when the swallowing is over | Quitting halfway costs nothing, pressing twice cannot eat twice | At the button press |
| 2026-12-26 | Logo: the user's first concept, version "4-last-light" in the game | One light that holds the sick air back says what the game is about | Airborne, Rooted, Consumed (all in `brand/`) |
| 2026-12-26 | Published with GitHub Pages after types, tests and build pass | Free, one link that always shows the newest version | itch.io |
| 2026-12-26 | Time keeps running while the inventory is open | Searching costs time, like reading | Pausing |
| 2026-12-26 | No food kills in about 8 days instead of weeks, no water in about 3 | Hunger has to matter in a playable time | Real durations |
| 2026-12-26 | Difficulty changes how fast needs fall, not how fast health is lost at zero | One clear meaning for the setting | Multiplying both |
| 2026-12-26 | Exhaustion makes the player fall asleep on the floor, it does not kill | A clear consequence that fits the theme | Health loss from tiredness |
| 2026-12-26 | Every death ends the run for now, and the screens say so | The death rules need saves (phase 7) | Pretending the rules work |
| 2026-12-26 | Cooking gets its own skill tree, recipes, remedies and strengthening meals (game.md section 32, asked for by the user). First cooking in Milestone 2 | Needs a stove, fuel, skills and the disease to mean something | Adding it to Milestone 1 |
| 2026-12-26 | Quitting and sleeping are saved separately | Quitting must not move the point a death returns to | One save |
| 2026-12-26 | The death rule is written at once, before any button is pressed | Closing the page on the death screen must not undo a death | On the button |
| 2026-12-26 | Returning to the last sleep gives at least 40% health, 20% food, 25% water and 40% rest | Sleeping while nearly dead would otherwise be a dead end | Exact old values |
| 2026-12-26 | A new survivor arrives at 07:00, at least 12 hours after the death, at the front door of the same apartment | Only this place exists; game.md wants somewhere else, which comes with the city | Same moment, same bed |
| 2026-12-26 | The dead are covered with a blanket | Respectful, and clear at a glance | A visible body |
| 2026-12-26 | A save that breaks any rule is refused as a whole | Half a loaded run is worse than a clear message | Repairing silently |
| 2026-12-26 | All sounds are generated by the game's own code | Nothing to license or download, and every version can be tested | Free sound libraries |
| 2026-12-26 | The first decision is an answer to Nadia, not a menu | It belongs to the story and works before the city exists | A choice screen |
| 2026-12-26 | The decision changes messages and suggestions only, and the front door still says that the stairwell is not built | No pretended way out before phase 9 | Hiding it |
| 2026-12-26 | News and Nadia are recorded once with a free voice model | The user wanted real words; the browser's own voices differ on every computer and are often missing | Wordless speech (rejected by the user), browser voices |
| 2026-12-26 | Three own notes instead of real alert tones | Imitating real alerts is forbidden in many countries | Realistic tones |
| 2026-12-26 | Neighbours fall silent first, then sirens, then the city | Silence tells the story | Constant ambience |
| 2026-12-26 | Saves from version 0.7 keep running and get the messages, but no introduction | Running games must survive updates | Starting over |
| 2026-12-26 | The phone is in the pocket, and Nadia calls when the player says they are coming (asked for by the user) | More personal than a text | Phone on the bedside table |
| 2026-12-26 | The menus show a real 3D window with rain and a lamp, after a picture from the user | It can move, fits every window size, and shows the same city as the game | Showing the picture itself, a video |
| 2026-12-26 | Icons are drawn in `src/ui/icons.ts` | One style, no download, no licence to track | An icon library |
| 2026-12-26 | `npm test` uses 6 workers | With one per core, two tests ran out of time, and the suite took twice as long | Longer time limits |
| 2026-12-26 | Messages are page text placed exactly on the glass of the 3D phone (asked for by the user, after a picture) | Looks like the phone in the hand, and buttons, scrolling, keyboard and screen readers keep working | Drawing the text into the 3D picture |
| 2026-12-26 | The phone shows no battery, although the picture has one | The phone has no battery in the game yet; a red one would announce something that never happens | A painted battery |
| 2026-12-26 | Things happen when the hand arrives, 0.17 s after the key, also if the player already looks away | Cause and effect belong together, and no key press is lost | At once, with the hand as decoration |
| 2026-12-26 | `Gait` counts the steps for both the view and the footstep sounds | They cannot drift apart | Two separate counters |
| 2026-12-26 | Moving with every step can be switched off, and is off with reduced motion | It makes some people feel ill | Always on |
| 2026-12-26 | Free hand model from the WebXR input profiles instead of better sculpting (asked for by the user) | Real anatomy and joints; sculpted fingers always looked swollen | Improving the sculpted hand |
| 2026-12-26 | Grips are worked out ahead of time by `tools/solve-hands.mjs` and stored | Fingers touch exactly, a test can prove it, and it costs nothing in the game | Placing every joint by hand, or solving while playing |
| 2026-12-26 | Joints of the hand are sent with each drawing, not in a texture as three.js does | The texture was read half finished on this computer, which tore the hand | `SkinnedMesh` |
| 2026-12-26 | The reporter speaks by telephone over filmed scenes | No free way gives a believable face; it also fits a night in which people stay away | A generated presenter |
| 2026-12-26 | The broadcast follows the real clock, not the steps of the game | On a slow computer picture and voice would drift apart | Game steps |
| 2026-12-26 | One click moves one item, Shift the whole stack | Asked for by the user; no question can be answered wrongly and nothing is lost | Whole stack at once |
| 2026-12-26 | No disease in the body line | It is not simulated yet; showing it would pretend | A placeholder |
| 2026-12-26 | Real recordings for footsteps (download approved by the user) | Calculated steps sounded artificial, and this is the sound heard most often | Better synthesis |
| 2026-12-26 | A step the physics engine drops is tried again, only where no wall is touched | It stopped the player for one picture; near walls a retry pressed the body into them | Splitting the movement, a larger gap to the floor (both measured, both worse) |
| 2026-12-26 | The head turns against its own movement (`GAIT.gaze`) | Eyes do the same, so what is ahead stays still while the body moves | Less movement altogether |
| 2026-12-26 | The news plays while the apartment downloads; the rooms are built after it | It needs 0.5 MB of the 6.6 MB, and lasts longer than most downloads | Waiting for everything before the news |
| 2026-12-26 | The physics program is taken out of its library during the build (`tools/files.js`) | As text inside the code it was a third larger and held up the title | The other Rapier package, which needs more build tools |
| 2026-12-26 | Fabrics at 512 pixels, roughness at half size | Compared side by side from close up: no visible difference, 2 MB less | Stronger compression of everything |
| 2026-12-27 | Places outside bring their own light in the shader, without lamps of the 3D engine | The street then costs no more to draw than the living room | More lights and shadows for everything |
| 2026-12-27 | Only places that can be seen from here are drawn; doors between two places are drawn from both sides | Nine floors, two shops and a street would be too much at once | Drawing everything, loading screens between places |
| 2026-12-27 | Others take one thing at a time, decided by seed and hour, never where the player is | The same run always gives the same result, and nothing vanishes before the player's eyes | Emptying places at fixed days |
| 2026-12-27 | Nothing is taken from home | Losing the safe place without a warning would feel unfair; raids come with other people | Taking from everywhere |
| 2026-12-27 | Open cars are built by code | Poly Haven only has a covered one | Paid car models |
| 2026-12-27 | A save outside waits for the street, one at home does not | Nobody should wait for what cannot be seen yet | Waiting for everything |
| 2026-12-27 | Weather follows from the seed alone; a save only remembers what the player noticed | It is the same after a reload, and nothing can drift apart | Saving the state of the sky |
| 2026-12-27 | The temperature of the flat depends on the city's electricity | It gives the power cut a second meaning in winter | A heating system of its own |
| 2026-12-27 | A barometer instead of a radio for forecasts | It works without electricity and needs no new voices; the radio comes later | A spoken forecast now |
| 2026-12-27 | Cold lowers warmth and in the end health, never causes the disease | game.md section 31 | Catching a cold from rain |
| 2026-12-27 | Rain, snow and wet ground are worked out by the graphics card | A storm then costs about as much to draw as a clear day | Moving every drop in the program |
| 2026-12-27 | No lightning flashes and a third of the drops with reduced motion | Flashes can hurt | The same picture for everyone |
| 2026-12-27 | Every person has a hidden limit, and the air breathed in counts against it | Risk adds up fairly over time, and the result does not depend on how often it is worked out | A roll of the dice every few seconds |
| 2026-12-27 | One moment decides between recovery and death, at the end of the second stage | What was done before it counts, and afterwards the player can still say goodbye to their plans | A roll at every stage |
| 2026-12-27 | Loading the same save rolls the same numbers | Loading again and again would otherwise cure everyone | Fresh numbers after each load |
| 2026-12-27 | Air is kept for five places, not for every room | Doors between them decide what the player can do about it; more would not be noticed | A simulation of air currents |
| 2026-12-27 | False alarms cost breath and rest, never health | They should unsettle, not punish | Only texts without effect, which players would see through |
| 2026-12-27 | People are made by code, with masks, hoods and gloves | Free, no download, everyone looks different, and covered faces fit the story and hide what code cannot do well | Free character models, which all look alike and come with game-hero bodies |
| 2026-12-27 | Nobody says or shows for certain that someone is ill | game.md: the threat stays unseen; a cough is a hint | A mark on the infected |
| 2026-12-27 | At most six people, none in the stairwell | The computer time goes into how they look and behave, not into their number | A crowd |
| 2026-12-27 | Giving is rewarded with true information, not with items | It fits people who have nothing, and helps without becoming a shop | Trade, a reputation score |
| 2026-12-27 | After hours asleep or upstairs others are about | Cheaper than following everybody all the time, and nobody can notice | Simulating every person all day |
| 2026-12-27 | About half of the people carry the disease, and a trip among them doubles the risk of an empty street | Measured with a bot on three levels. People have to matter, but the weather, the body and the air have to matter as well | A higher risk, where every trip looks the same in the end |
| 2026-12-27 | The sun runs a little north of its true path | The street runs from east to west, so morning and evening light shines along it with long shadows | A true path, where the street lies in shade for most of the day |
| 2026-12-27 | The level is guessed from the name of the chip, then corrected by how fast pictures really come | Right from the first picture, without a test at the start | A speed test before the menu, which makes everyone wait |
| 2026-12-27 | Distances are drawn before colours | Light is the expensive part. The hall went from 22 to 9 ms in a trial, with not one pixel changed in ten views | Fewer lamps, simpler rooms |
| 2026-12-27 | Balanced smooths edges afterwards, only Beautiful looks at every edge | The better way costs about 20 ms on the Intel chip | One way for all |
| 2026-12-27 | The sun, its glare and the brightness at each height are taken out of the sky photos | Our sun moves and the weather decides how bright it is; a photo must never contradict them | Showing the photos as they are, with a sun that stands still |
| 2026-12-27 | Skies are 2048 pixels wide and arrive after the flat | 0.24 MB instead of 146, and no longer wait at the start. Until then the sky is painted | Full size, or loading before the game starts |
| 2026-12-27 | Light shafts are drawn outside only | The windows of the flat face north, so the sun never shines straight in | Shafts at home that the sun could not make |
| 2026-12-27 | Fast has no shafts and no motion blur | Both need the finishing step that Fast leaves out. Fog hides about the same on each level | The finishing step on every level |
| 2026-12-27 | Every drawing layer has a name in one list, `src/world/layers.ts` | Two features used the same number, and furniture vanished whenever hands were drawn. A test now refuses doubles | Numbers where they are used |
| 2026-12-27 | Room doors always open into the room, and a leaf that stands open blocks nobody. Replaces the swing away from the player | The hall is 1.6 m wide: the leaf filled it and came back at whoever stood there | A wider hall, planned as well |
| 2026-12-27 | Unseen places go to the graphics card a few pieces per picture | The first look at the street took up to 0.7 s | All at once while loading, which makes everyone wait longer |
| 2026-12-27 | Cars from OpenX Assets and people from Microsoft Rocketbox (user approved 610 MB). Replaces cars and people made in code | The user found both unconvincing. Free, unbranded, and with captured movement | Better shapes in code |
| 2026-12-27 | Originals stay on the computer, 4 MB go into the game. Walks follow the metres walked, not the time | Short loading, no sliding feet | Shipping the original files; playing movements by time |
| 2026-12-27 | People sit on the ground with a pose worked out from sitting on a chair | The library has no such movement, and there are no chairs in the street | Another download |
| 2026-12-27 | A jump lifts the feet 42 cm, and nobody climbs or jumps on from an edge | Real people jump about that high. Counters, railings and barriers stay limits | Higher jumps; climbing onto things, a feature of its own |
| 2026-12-28 | The lift runs while there is electricity and always finishes its ride. Its static walls stand on every floor, only the cabin moves | The user found nine floors on foot too much. Nobody may be locked in by a power cut or a save | A lift that works for ever; one that can trap the player |
| 2026-12-28 | Houses are drawn by the shader, with six kinds of fronts, and only what sticks out is a shape | Detail for hundreds of houses at no measured cost in the street | Models for every house, which need downloads |
| 2026-12-28 | The news uses the cars and people of the game and waits for their files (about 3 MB) | They are needed anyway a minute later, and boxes never look like footage | New downloads; shapes in code |
| 2026-12-28 | Beacons flash less than twice a second | Faster flashing can harm people with epilepsy | Real speed |
| 2026-12-28 | The first newcomer always needs medicine, later ones by a chance while nobody else does | The user met nobody who asked and thought it was removed | Pure chance |
| 2026-12-28 | Which cars are locked follows from the seed; only what the player did to them is saved | Nothing extra to save, and loading gives the same street | Saving every lock |
| 2026-12-28 | Three cars are never locked, and the estate's boot always is | Something is reachable without a crowbar, and older runs keep their car | All by chance |
| 2026-12-28 | New breakable doors lead into real rooms, not to an empty wall | No fake doors; force must be worth it | Doors that open onto nothing |
| 2026-12-28 | Damage of weapons is real for glass and wood, and the inventory names blows, not promises about fights | Nobody can be fought yet, and nothing may pretend to work | Damage numbers for enemies that do not exist |
| 2026-12-28 | Boot linings and door panels are made by tools/pack-cars.mjs from the metal of each car | They fit without hand work and cost nothing while playing | Separate meshes built in the game |
| 2026-12-28 | A bag that is not worn holds as much as when worn, its weight counts in full, and only one bag deep | Asked for by the user; without a limit bags in bags would hold everything | Extra slots without limits |
| 2026-12-28 | The insides of the cars are made by tools/car-cabin.mjs | Free, no download, and each car gets its own colours | Bought or downloaded interiors |
| 2026-12-28 | The run of the player is computed, the walk is recorded | There is no recorded run on disk, and a new one would be a download | Stretching the walk |
| 2026-12-28 | Luggage in cars shows only while something can be found | Asked for by the user; it must never promise what is not there | Fixed decoration |
| 2026-12-28 | Nothing worn on the body has weight, bags included, but their contents do | Asked for by the user for clothes; one rule for the whole body is easier to understand | Only clothes free, bags counted |
| 2026-12-28 | Candlelight is worked out in every material, like the torch, with the walls of its room and the open doors as its limits | Adding a lamp to the scene would build every material again, and a candle would shine through walls | A point light with shadows for each candle |
| 2026-12-28 | An easier difficulty continues the run from a save | Every system reads its numbers at the start, so nothing can keep an old one | Changing numbers in all systems while they run |
| 2026-12-28 | Parts are used up when a piece of work is finished, and the minutes spent on it are kept | Stopping halfway must lose nothing, whatever interrupts it | Taking parts at the start and giving them back |
| 2026-12-28 | Tools wear out now, clothes and doors not yet | Repairing needs something that is worn. The rest belongs to phases 18 and 21 | Repairs without wear |
| 2026-12-28 | The wooden box is a thing like a bag, opened where it stands | Uses the same rules and saves as bags, and gives wood and nails a purpose before the base | Waiting for shelves and boxes in phase 17 |
| 2026-12-28 | A workbench can be built at home before the base phase | The user asked for it. The game chooses the exact place in front of the player and refuses bad ones | Placing it freely by hand, which belongs to phase 17 |
| 2026-12-29 | The workbench is placed with a see-through outline that the player moves and turns | The user asked for it. Shelves and boxes of phase 17 can use the same | The game choosing the place (0.28.0) |
| 2026-12-29 | Everything that is built to work at can be packed up and set up again | The user asked for it. The workbench is the only one so far. Later stations get the same pair of jobs, `packUp` and `setUp` | Only taking it apart into boards |
| 2026-12-29 | Each kind of workbench folds in its own way, from the same pieces that it stands there with (`folding.ts`) | Nothing jumps when the real bench takes the place of the pieces, and later stations get a sequence of their own | One animation for all of them |
| 2026-12-29 | What is cooked stays in the pot, and the pot is an item with its dish | It can be saved, carried, weighed and spoiled like everything else | A list of meals beside the inventory |
| 2026-12-29 | New food replaces cereal, crackers and bread in the lists of what is found | The city does not hold more energy than before. Only older saves get the new food on top, once | Adding it for everybody |
| 2026-12-29 | Fingers move in one layer above the grips, and only open around a held thing | It reaches every action at once, and no finger can sink into what it holds | A film of finger movement for each action |
| 2026-12-29 | A stove or a fire is an item that holds one pot, and its fuel is what is left of the item | Saving, carrying and burning down work as they do for candles | A separate list of fires |
| 2026-12-29 | A leftover stew needs no recipe | Otherwise nobody could find out a dish by trying | Hiding it behind a card like the others |
| 2026-12-29 | Reading a recipe card does not use it up, and nobody else takes it | A new survivor in the same city can find it again | Cards that vanish when read |
| 2026-12-30 | One connected world of 4.9 by 3 km with a fixed geography; the seed only decides what is in it (asked for by the user) | A real place with neighbourhoods one can know, and still another game each time | Everything generated, or everything fixed |
| 2026-12-30 | Reaching Nadia is a goal that may be ignored, not a storyline (asked for by the user) | The game stays open | Chapters |
| 2026-12-30 | Loading was tested with grey blocks before any new street was built | It was the largest risk. Building a place as today takes about 100 ms, and a picture may take 16 | Building the first block and measuring then |
| 2026-12-30 | The loading test stays online behind `?test=world` | The user and friends can check their own computers | A test only for developers |
| 2026-12-30 | Places have traits (open, cold, overlooks the street), and rules ask for the trait and not for the name | A second street needs no change in weather, disease, light or loot | Longer lists of names |
| 2026-12-30 | A save remembers the rules that made its world | An update must never turn an old game into another place | Only the seed |
| 2026-12-30 | Walls and furniture of a sector are grouped solids without a body | A change costs 0.1 ms instead of 10 to 15 | Fewer solids at a time, which was tried and did not help |
| 2026-12-30 | Sectors stay at 128 m | All three sizes were smooth, and this one needs the fewest drawing calls | 64 and 96 m |
| 2026-12-30 | The barrier is cut only at night, given up on day 7 on every difficulty, and bolt cutters are always in the caretaker's room | Approved by the user: nobody is ever shut in | By difficulty; by chance |
| 2026-12-31 | Only shapes of the new street are streamed, everything solid is built with the run | Nobody can fall through ground that has not come yet | Streaming the physics too |
| 2026-12-31 | Things are left out from afar by their layers, not by `visible` | `visible` belongs to whoever placed them, and shadows stay | A second flag for each thing |
| 2026-12-31 | The search for torn soft bodies in the physics library is switched off | There are none, and it cost more than the step itself | Leaving it |
| 2027-01-01 | The rooms of No. 17 are built with the run, and only their pictures and shapes on the graphics card come and go | Nothing that was taken can come back, and nobody falls through a floor that is not there yet | Building and removing whole rooms |
| 2027-01-01 | Whether the street is drawn from inside is decided from above, through one opening after another | A few sums for each picture, and no window is ever missed by looking up or down | Asking the graphics card; always drawing it |
| 2027-01-01 | A door between two places takes the light of the flat as soon as it stands open | It stands inside the flat then. With the light of the stairs it was black | Two doors, one for each side |
| 2027-01-01 | Bolt cutters open the padlock without anybody minding, a crowbar and blows are heard | The quiet tool should be worth finding | One noise for every way |
| 2027-01-01 | Whoever stands in a doorway goes back and lets the player pass | Nobody can step aside there, and the player must never be locked in | Walking through people; wider doors |
| 2027-01-01 | The shed is locked for other people too, the launderette is not | What lies behind a lock waits for the player, as in 9B and 2B | Everything taken by others alike |
| 2027-01-01 | The avenue opens together with the west barrier, on the same day | One line of soldiers is given up as a whole, and no save needs a second state | A day of its own |
| 2027-01-01 | Avenue and park are two places for light and drawing, but one quarter for people | They hang together by two open ways, and nobody should turn back at a line that cannot be seen | A quarter for each |
| 2027-01-01 | What houses hide is left out by where somebody stands | A few comparisons for each picture, and the longest views stay near the budget | Asking the graphics card |
| 2027-01-01 | The supermarket may hold a little more food than the market, never more than 1.6 times as much | The plan promised the most food in Linden, and bare shelves | Full shelves, or hardly anything |
| 2027-01-01 | Eating until full uses whole portions and may go over by at most half of one | Nobody wants to count, and food is not wasted | Stopping below full, or eating everything |
| 2027-01-01 | The roller door opens freely from inside, and from the street only by force at one of its ends | Its bolts are inside. Whoever came over the yard has earned a wide way out | A key somewhere; always open |
| 2027-01-01 | The workshop is untouched in older saves too | It was locked all the time, as in a new run | Ageing it like an open shop |
| 2027-01-01 | Bricks always lie flat, decided where walls are built and not at each wall | No new wall can get it wrong | Setting the direction by hand |
| 2027-01-01 | The bathroom of flat 11 is a darkroom | Two flats of one house must not look alike, and the red light is remembered | A second ordinary bathroom |
| 2027-01-01 | Most of the medicine of the house is in the barred flat | Whoever brings a crowbar earns it, and it tells who lived there | Spread over both flats |
| 2027-01-01 | The whole day is played by a script that walks, looks and uses things by the rules of the game, started by hand | It takes too long for every publishing, and a test that jumps from place to place would prove nothing | Teleporting; no such test |
