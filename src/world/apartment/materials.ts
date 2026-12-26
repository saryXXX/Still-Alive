import * as THREE from 'three';
import * as paint from './textures';

export type MaterialName = 'boards' | 'wood' | 'wall' | 'tile' | 'cloth' | 'matte' | 'gloss' | 'metal' | 'glass';
export type Materials = Record<MaterialName, THREE.Material>;

export const ROOMS = ['bedroom', 'living', 'kitchen', 'bathroom', 'hall'] as const;
export type RoomName = (typeof ROOMS)[number];

/** Windows as centre and size in apartment coordinates, all on the north wall (Z = 0). */
export const WINDOWS = {
  bedroom: { x: [1.1, 2.7], y: [0.9, 2.25] },
  living: { x: [4.7, 7.1], y: [0.62, 2.3] },
  kitchen: { x: [8.7, 9.9], y: [1.12, 2.2] },
} as const;

/** Light that has bounced around the rooms. Shared by every material in the apartment. */
export interface RoomLight {
  uOrigin: THREE.IUniform<THREE.Vector3>;
  /** Sky brightness coming through each window, curtains included. */
  uWindow: THREE.IUniform<THREE.Vector3[]>;
  uRoom: THREE.IUniform<THREE.Vector3[]>;
  uContact: THREE.IUniform<THREE.Texture | null>;
}

export const createRoomLight = (origin: THREE.Vector3): RoomLight => ({
  uOrigin: { value: origin },
  uWindow: { value: [0, 1, 2].map(() => new THREE.Vector3()) },
  uRoom: { value: ROOMS.map(() => new THREE.Vector3()) },
  uContact: { value: null },
});

const size = Object.values(WINDOWS).map(({ x, y }) =>
  `vec4(${((x[0] + x[1]) / 2).toFixed(3)}, ${((y[0] + y[1]) / 2).toFixed(3)}, ${(x[1] - x[0]).toFixed(3)}, ${(y[1] - y[0]).toFixed(3)})`);

const LIGHT_FUNCTIONS = /* glsl */ `
  varying vec3 vApartment;
  uniform vec3 uOrigin;
  uniform vec3 uWindow[3];
  uniform vec3 uRoom[5];
  uniform sampler2D uContact;

  /** Soft light from a window of the given centre and size. */
  vec3 windowLight(vec3 p, vec3 n, vec4 w, vec3 sky) {
    vec3 to = vec3(w.xy, 0.0) - p;
    // Aim at the nearest part of the opening, so wide windows light widely.
    to.x = sign(to.x) * max(abs(to.x) - w.z * 0.35, 0.0);
    to.y = sign(to.y) * max(abs(to.y) - w.w * 0.35, 0.0);
    float d2 = dot(to, to) + 0.05;
    vec3 dir = to / sqrt(d2);
    float facing = max(0.12 + 0.88 * dot(n, dir), 0.0);
    float leaving = max(-dir.z, 0.0);
    return sky * w.z * w.w * facing * (0.15 + 0.85 * leaving) / (d2 + 1.1);
  }

  vec3 roomLight(vec3 n) {
    vec3 p = vApartment - uOrigin + n * 0.06;
    vec3 light;
    if (p.z < 4.25) {
      if (p.x < 3.85) light = uRoom[0] + windowLight(p, n, ${size[0]}, uWindow[0]);
      else {
        // The living room and kitchen share a wide opening, so their light blends across it.
        float kitchen = smoothstep(7.3, 8.6, p.x);
        light = mix(uRoom[1], uRoom[2], kitchen)
          + windowLight(p, n, ${size[1]}, uWindow[1]) * (1.0 - 0.75 * kitchen)
          + windowLight(p, n, ${size[2]}, uWindow[2]) * (0.2 + 0.8 * kitchen);
      }
    } else light = p.x < 2.65 ? uRoom[3] : uRoom[4];
    // Bounced light mostly comes from above and is weaker in corners and under furniture.
    light *= 0.88 + 0.12 * n.y;
    float contact = texture2D(uContact, vec2(p.x / 10.4, 1.0 - p.z / 7.0)).r;
    float open = mix(contact, 1.0, smoothstep(0.02, n.y > 0.5 ? 0.12 : 0.7, p.y));
    float ceiling = mix(0.72, 1.0, smoothstep(0.0, 0.35, 2.7 - p.y + (n.y < -0.5 ? 0.35 : 0.0)));
    return light * open * ceiling;
  }
`;

/** Adds the shared room light to a standard material. */
export function lit<T extends THREE.MeshStandardMaterial>(material: T, light: RoomLight): T {
  // Shadows start at the near face, so light cannot creep around the far edge of a thin wall.
  material.shadowSide = material.side === THREE.DoubleSide ? THREE.DoubleSide : THREE.FrontSide;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, light);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vApartment;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvApartment = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${LIGHT_FUNCTIONS}`)
      .replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\nirradiance += roomLight(inverseTransformDirection(normal, viewMatrix));');
  };
  material.customProgramCacheKey = () => 'apartment';
  return material;
}

export type Surfaces = Record<'boards' | 'wood' | 'wall' | 'tile' | 'cloth', paint.Surface>;

/** Paints the surfaces one at a time, so the title screen keeps moving meanwhile. */
export async function paintSurfaces(): Promise<Surfaces> {
  const painters = { boards: paint.floorBoards, wood: paint.woodGrain, wall: paint.plaster, tile: paint.tiles, cloth: paint.cloth };
  const done: Partial<Surfaces> = {};
  for (const name of Object.keys(painters) as (keyof Surfaces)[]) {
    await new Promise((resolve) => setTimeout(resolve, 30));
    done[name] = painters[name]();
  }
  return done as Surfaces;
}

export function createMaterials(light: RoomLight, surfaces: Surfaces): Materials {
  const make = (surface: paint.Surface | null, roughness: number, bumpScale = 1, extra: THREE.MeshStandardMaterialParameters = {}) =>
    lit(new THREE.MeshStandardMaterial({
      vertexColors: true, roughness, bumpScale, ...(surface && { map: surface.map, bumpMap: surface.bump }), ...extra,
    }), light);
  return {
    boards: make(surfaces.boards, 0.5, 0.6),
    wood: make(surfaces.wood, 0.58, 0.25),
    wall: make(surfaces.wall, 0.94, 0.12),
    tile: make(surfaces.tile, 0.3, 0.8),
    cloth: make(surfaces.cloth, 1, 0.5, { side: THREE.DoubleSide }),
    matte: make(null, 0.85),
    gloss: make(null, 0.24),
    metal: make(null, 0.34, 1, { metalness: 0.35 }),
    glass: new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.14, roughness: 0.05, depthWrite: false }),
  };
}

/** Plain stand-ins, so tests can build the apartment without a browser canvas. */
export function plainMaterials(): Materials {
  const names: MaterialName[] = ['boards', 'wood', 'wall', 'tile', 'cloth', 'matte', 'gloss', 'metal', 'glass'];
  return Object.fromEntries(names.map((name) => [name, new THREE.MeshBasicMaterial({ name })])) as unknown as Materials;
}
