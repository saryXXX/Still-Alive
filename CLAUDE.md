# STILL ALIVE

First-person survival game in the browser. Three.js, TypeScript, Vite. `game.md` is the master specification.

## Start of every session
1. Read `docs/PROJECT_STATE.md` and `docs/CURRENT_TASK.md`.
2. Check the code matches them. Tested code is the truth, not the notes.
3. Continue with the current task. Phases are in `docs/MILESTONE_2_PLAN.md` (finished ones in `docs/MILESTONE_1_PLAN.md`). Installed skill packs: `docs/TOOLS.md`; the rules here win over theirs.

## Commands
- `npm run dev`: play at http://127.0.0.1:5180
- `npm test`, `npm run typecheck`, `npm run build`

## Rules
- Never touch `C:\Users\Sary\door_e-com_website`. It is a separate project with uncommitted work.
- No commits, publishing, purchases or accounts without the user's approval.
- Free, properly licensed assets only. List each in `docs/ASSET_CATALOG.md`. Show the user the list before downloading models or sounds.
- No fake features: a menu option appears only when the system behind it works.
- Difficulty numbers live only in `src/balance/`. Player-facing text lives only in `src/i18n/`.
- Game time comes from `GameClock`, never from `Date` or `setTimeout`.
- No zombies. Infected people are people. Never call something done before testing it.
- At the end of a phase, follow the `project-continuity` skill.
