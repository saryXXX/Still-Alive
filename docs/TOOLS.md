# Tools for Claude
Installed 2026-12-27 at the user's request, on this computer only. They are not part of the game and are kept out of Git through `.git/info/exclude`, because the repository is public.

| Tool | Version | Where | Use here |
|---|---|---|---|
| [Claude Code Game Studios](https://github.com/Donchitos/Claude-Code-Game-Studios) (MIT) | `abc0de7` | `.claude/skills` (78), `.claude/agents` (49), plus the docs and scripts they read | Reviews, balance, playtest and planning helpers |
| [godogen](https://github.com/htdt/godogen) (MIT) | `07eaa1d` | `.claude/skills/engine-guide`, `asset-gen` | `engine-guide` has a three.js guide. `asset-gen` mostly needs paid keys |
| [sprite-gen](https://github.com/aldegad/sprite-gen) (Apache-2.0) | 4.7.0 | `.claude/skills/sprite-gen`, own Python environment in `.venv` | Free local tools: cutting out, slicing, recolouring. Drawing new pictures needs an account or paid key |
| [Unity MCP](https://github.com/CoplayDev/unity-mcp) (MIT) | 10.4.0 | `.mcp.json` | Does nothing until the Unity editor and its package are installed. Usage reports switched off |

## Rules
- `CLAUDE.md` and `game.md` win over anything these packs say. The engine stays Three.js.
- No paid generation, no keys, no accounts without the user's approval.
- Not installed from Game Studios: its automatic hooks, permission settings, path rules, `CLAUDE.md` and `project.yaml`. They would act on every command and could clash with this project's rules.
- Do not run its setup skills (`start`, `adopt`, `setup-engine`) without asking: they write files into the project.
