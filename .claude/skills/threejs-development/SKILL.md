---
name: threejs-development
description: Rendering rules for STILL ALIVE. Use when adding scenes, models, materials, lights, shaders or physics, or when frame time gets worse.
---
# Budget (1080p, 60 FPS is 16.7 ms per frame)
- Aim for under 8 ms rendering on the RTX 4060. The browser may pick the Intel GPU instead, so the game must stay playable there.
- Under 300 draw calls. Use `InstancedMesh` for repeats and merge static geometry per room.
- One shadow-casting light at a time, plus at most a few small unshadowed ones. Bake or fake the rest.
- Pixel ratio is capped at 2.

# Conventions
- 1 unit is 1 metre, Y is up, the player looks toward negative Z at the start.
- Random layout uses a seeded generator, so a world is the same after a reload.
- Physics (Rapier) runs in the fixed update step. Rendering blends between the last two steps.
- Models: GLB, textures up to 2K, compressed where possible. Dispose geometry, materials and textures when leaving a district.
- Custom shaders end with `#include <colorspace_fragment>`, or colours come out too dark.

# Measuring
`renderer.info.render` gives draw calls and triangles. In dev, `window.game` is available in the console.
A hidden browser pane limits frames to about 1 per second, so FPS measured there is meaningless. Time a render followed by `readPixels` instead.
