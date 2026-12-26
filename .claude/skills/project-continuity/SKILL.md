---
name: project-continuity
description: End-of-phase checkpoint and session handover for STILL ALIVE. Use when finishing a phase or ending a session.
---
# Checkpoint
1. Run the `game-testing` checks. Do not continue on a failure.
2. Update `docs/PROJECT_STATE.md`: phase, what works, what is partial, bugs, next task.
3. Rewrite `docs/CURRENT_TASK.md` for the next task, with acceptance criteria.
4. Add to `DECISIONS_LOG.md` (choices and why), `SYSTEMS_CATALOG.md` (status), `TESTING_LOG.md`, `CHANGELOG.md`, and `ASSET_CATALOG.md` if assets changed.
5. Tell the user what works, what is partial, what is missing, and how to launch it.

Statuses: Planned, In development, Implemented, Tested, Verified complete.
Write only what was checked. Keep notes short; they support the game and do not replace it.
