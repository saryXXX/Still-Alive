# Decisions
| Date | Decision | Why | Alternatives |
|---|---|---|---|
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
