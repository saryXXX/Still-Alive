import * as THREE from 'three';
import { TORCH, TORCH_LIGHT } from '../torch';
import { fetchPeople, pictures } from '../../people/bodies';
import { fetchCars } from '../district/cars';
import { BOUNCED, Bounce, loadBounce, type BounceUniforms } from '../bounce';
import { placeLit, type PlaceLight } from '../district/light';
import { fetchDistrict, laterTexture, loadModels, loadTexture, type ModelName, type Models } from './models';
import * as paint from './textures';

const NAMES = ['boards', 'slate', 'wood', 'wall', 'tile', 'cloth', 'wool', 'carpet', 'matte', 'gloss', 'metal', 'glass', 'skin', 'asphalt', 'pavement', 'terrazzo', 'brick', 'concrete', 'paint', 'oldBrick', 'plaster', 'cobbles', 'parquet', 'oldBoards', 'wallpaper', 'grass', 'leaves', 'workFloor'] as const;
export type MaterialName = (typeof NAMES)[number];
export type Materials = Record<MaterialName, THREE.Material> & { models: Models | null; /** The same surfaces for another place. */ under(light: PlaceLight): Materials; };

/** The south wall of the hall. Wide enough to pass somebody, or an open door. */
export const HALL_SOUTH = 6.45;
export const ROOMS = ['bedroom', 'living', 'kitchen', 'bathroom', 'hall'] as const;
export type RoomName = (typeof ROOMS)[number];

/** Windows as centre and size in apartment coordinates, all on the north wall (Z = 0). */
export const WINDOWS = {
  bedroom: { x: [1.1, 2.7], y: [0.9, 2.25] },
  living: { x: [4.7, 7.1], y: [0.62, 2.3] },
  kitchen: { x: [8.7, 9.9], y: [1.12, 2.2] },
} as const;

/** Light that has bounced around the rooms. Shared by every material in the apartment. */
export interface RoomLight extends BounceUniforms {
  uOrigin: THREE.IUniform<THREE.Vector3>;
  /** Sky brightness coming through each window, curtains included. */
  uWindow: THREE.IUniform<THREE.Vector3[]>;
  uRoom: THREE.IUniform<THREE.Vector3[]>;
  uContact: THREE.IUniform<THREE.Texture | null>;
  /** Light on the player's hands while they are away from the flat, and 1 when it counts. */
  uAway: THREE.IUniform<THREE.Vector4>;
  /** Not for the graphics card: adds up the bounced light. */
  bounce: Bounce;
}
export type AnyLight = RoomLight | PlaceLight;

export const createRoomLight = (origin: THREE.Vector3, bounce = new Bounce('home')): RoomLight => ({
  bounce, ...bounce.uniforms,
  uOrigin: { value: origin },
  uWindow: { value: [0, 1, 2].map(() => new THREE.Vector3()) },
  uRoom: { value: ROOMS.map(() => new THREE.Vector3()) },
  uContact: { value: null },
  uAway: { value: new THREE.Vector4() },
});

const size = Object.values(WINDOWS).map(({ x, y }) =>
  `vec4(${((x[0] + x[1]) / 2).toFixed(3)}, ${((y[0] + y[1]) / 2).toFixed(3)}, ${(x[1] - x[0]).toFixed(3)}, ${(y[1] - y[0]).toFixed(3)})`);

const LIGHT_FUNCTIONS = /* glsl */ `
  varying vec3 vApartment;
  uniform vec3 uOrigin;
  uniform vec3 uWindow[3];
  uniform vec3 uRoom[5];
  uniform sampler2D uContact;
  uniform vec4 uAway;
  ${BOUNCED}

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
    // The wall around a window sees nothing of its own window, only the lit room in front of it.
    float returned = 0.0245 * max(n.z, 0.0) * (1.0 - uBounceOn);
    return sky * w.z * w.w * (facing * (0.15 + 0.85 * leaving) / (d2 + 1.1) + returned);
  }

  /** Corners get less bounced light. The strength depends on how much the surface faces the wall. */
  float corner(vec3 p, vec3 n, vec4 room) {
    vec4 d = max(vec4(p.x - room.x, room.y - p.x, p.z - room.z, room.w - p.z), 0.0);
    vec4 toward = 0.5 - 0.5 * vec4(n.x, -n.x, n.z, -n.z);
    vec4 k = 1.0 - 0.62 * toward * exp(-d * 4.2);
    return k.x * k.y * k.z * k.w;
  }

  /** How much of a window a reflected ray hits, blurred by roughness and distance. */
  float pane(vec3 p, vec3 r, vec4 w, float rough) {
    float t = p.z / max(-r.z, 0.02);
    vec2 hit = abs(p.xy + r.xy * t - w.xy) - w.zw * 0.5;
    float blur = 0.015 + t * rough * rough * 1.5;
    vec2 cover = 1.0 - smoothstep(vec2(-blur), vec2(blur), hit);
    // A wide blur spreads the same light over more surface.
    vec2 share = min(vec2(1.0), w.zw / (blur * 1.6));
    return cover.x * cover.y * share.x * share.y * step(r.z, -0.02);
  }

  vec3 roomLight(vec3 n) {
    if (uAway.w > 0.5) return uAway.rgb * (0.8 + 0.3 * n.y);
    vec3 p = vApartment - uOrigin + n * 0.06;
    vec3 light;
    float simple = 1.0 - uBounceOn;
    if (p.z < 4.25) {
      if (p.x < 3.85) light = simple * uRoom[0] + windowLight(p, n, ${size[0]}, uWindow[0]);
      else {
        // The living room and kitchen share a wide opening, so their light blends across it.
        float kitchen = smoothstep(7.3, 8.6, p.x);
        light = simple * mix(uRoom[1], uRoom[2], kitchen)
          + windowLight(p, n, ${size[1]}, uWindow[1]) * (1.0 - 0.75 * kitchen)
          + windowLight(p, n, ${size[2]}, uWindow[2]) * (0.2 + 0.8 * kitchen);
      }
    } else light = simple * (p.x < 2.65 ? uRoom[3] : uRoom[4]);
    // Bounced light mostly comes from above and is weaker in corners and under furniture.
    light *= 0.88 + 0.12 * n.y;
    float contact = texture2D(uContact, vec2(p.x / 10.4, 1.0 - p.z / 7.0)).r;
    float open = mix(contact, 1.0, smoothstep(0.02, n.y > 0.5 ? 0.12 : 0.7, p.y));
    float ceiling = mix(0.72, 1.0, smoothstep(0.0, 0.35, 2.7 - p.y + (n.y < -0.5 ? 0.35 : 0.0)));
    vec4 room = p.z < 4.25 ? (p.x < 3.85 ? vec4(0.0, 3.8, 0.0, 4.2) : vec4(3.9, 10.4, 0.0, 4.2)) : (p.x < 2.65 ? vec4(0.0, 2.6, 4.3, 7.0) : vec4(2.7, 10.4, 4.3, ${HALL_SOUTH.toFixed(2)}));
    light *= open * ceiling * corner(p, n, room);
    // Bounced light knows the corners already. Only the thin shade right under things is missing.
    if (uBounceOn > 0.5) light += bounced(vApartment, n) * mix(1.0, open, 0.75);
    return light;
  }

  /** What a shiny surface mirrors: the bright windows, and the room around them. */
  vec3 roomReflection(vec3 r, float rough) {
    vec3 p = vApartment - uOrigin;
    vec3 seen = roomLight(r) * 0.24;
    if (uAway.w > 0.5) return seen;
    if (p.z > 4.25 || p.z < 0.0) return seen;
    if (p.x < 3.85) return seen + uWindow[0] * 0.17 * pane(p, r, ${size[0]}, rough);
    return seen + uWindow[1] * 0.17 * pane(p, r, ${size[1]}, rough) + uWindow[2] * 0.17 * pane(p, r, ${size[2]}, rough);
  }
`;

// Lamps that are off are skipped. Without this they cost as much as lit ones.
const LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replaceAll('RE_Direct( directLight,', 'if ( directLight.visible ) RE_Direct( directLight,');

/** Adds the shared room light to a standard material. */
export function lit<T extends THREE.MeshStandardMaterial>(material: T, light: AnyLight): T {
  if ('uMin' in light) return placeLit(material, light);
  // Shadows start at the near face, so light cannot creep around the far edge of a thin wall.
  material.shadowSide = material.side === THREE.DoubleSide ? THREE.DoubleSide : THREE.FrontSide;
  material.onBeforeCompile = (shader) => {
    const { bounce: _, ...uniforms } = light;
    Object.assign(shader.uniforms, uniforms, TORCH);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vApartment;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvApartment = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${LIGHT_FUNCTIONS}\n${TORCH_LIGHT}`)
      .replace('#include <lights_fragment_begin>', `${LIGHTS}
        irradiance += roomLight(inverseTransformDirection(geometryNormal, viewMatrix)) + torch(vApartment, inverseTransformDirection(geometryNormal, viewMatrix));
        radiance += roomReflection(inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix), material.roughness);`);
  };
  material.customProgramCacheKey = () => 'apartment';
  return material;
}

export interface Library { tile: paint.Surface; surfaces: Record<Photo, SurfaceMaps>; models: Models; /** Done when the streets and shops have their pictures and models too. */ district: Promise<void>; }
interface SurfaceMaps { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture; }

/** Photographed surfaces: width in metres of one tile, and whether the grain must be turned to follow the pieces. */
const PHOTOS = {
  boards: { metres: 1.7, turned: true }, wall: { metres: 2, turned: false }, slate: { metres: 1.5, turned: false },
  wood: { metres: 1.6, turned: true }, cloth: { metres: 0.36, turned: false }, wool: { metres: 0.3, turned: false }, carpet: { metres: 0.6, turned: false },
  asphalt: { metres: 3, turned: false }, pavement: { metres: 2.4, turned: false }, terrazzo: { metres: 1.2, turned: false }, brick: { metres: 1.9, turned: false }, concrete: { metres: 2.2, turned: false },
  oldBrick: { metres: 2, turned: false }, plaster: { metres: 2.5, turned: false }, cobbles: { metres: 2.2, turned: false },
  parquet: { metres: 2, turned: false }, oldBoards: { metres: 2, turned: true }, wallpaper: { metres: 1.5, turned: false },
  grass: { metres: 2.6, turned: false }, leaves: { metres: 2.4, turned: false }, workFloor: { metres: 2.5, turned: false },
} as const;
/** Not needed inside the flat, so they arrive later. */
const LATER: readonly string[] = ['asphalt', 'pavement', 'terrazzo', 'brick', 'concrete', 'oldBrick', 'plaster', 'cobbles', 'parquet', 'oldBoards', 'wallpaper', 'grass', 'leaves', 'workFloor'];
type Photo = keyof typeof PHOTOS;

async function loadSurface(name: Photo): Promise<SurfaceMaps> {
  const [map, normalMap, roughnessMap] = LATER.includes(name)
    ? [laterTexture(`${name}_c`, name === 'asphalt' ? [90, 90, 85] : name === 'workFloor' ? [86, 87, 84] : name === 'cobbles' ? [99, 90, 78] : name === 'parquet' ? [137, 104, 70] : name === 'oldBoards' ? [170, 110, 56] : name === 'grass' ? [124, 112, 74] : name === 'leaves' ? [142, 112, 58] : [217, 212, 205], true), laterTexture(`${name}_n`, [128, 128, 255]), laterTexture(`${name}_r`, [255, 205, 0])]
    : await Promise.all([loadTexture(`${name}_c`, true), loadTexture(`${name}_n`), loadTexture(`${name}_r`)]);
  const { metres, turned } = PHOTOS[name];
  for (const texture of [map, normalMap, roughnessMap]) {
    texture.repeat.set(1 / metres, 1 / metres);
    if (turned) texture.rotation = Math.PI / 2;
  }
  return { map, normalMap, roughnessMap };
}

/** Everything the apartment looks need. Starts loading behind the title screen. */
export async function loadLibrary(): Promise<Library> {
  const names = Object.keys(PHOTOS) as Photo[];
  const [models, ...maps] = await Promise.all([loadModels(), ...names.map(loadSurface), loadBounce()]);
  pictures(); // Has to be known before the pictures are fetched.
  const district = Promise.all([fetchDistrict(models), fetchCars(), fetchPeople()]).then(() => {});
  district.catch(() => {}); // Reported when somebody goes there.
  return { tile: paint.tiles(), district, models, surfaces: Object.fromEntries(names.map((name, i) => [name, maps[i]])) as Library['surfaces'] };
}

/** `light` decides where the materials belong: each place outside the flat has a set of its own. */
export function createMaterials(light: AnyLight, library: Library): Materials {
  const { tile, surfaces } = library;
  let { models } = library;
  const make = (roughness: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
    lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness, ...extra }), light);
  const photo = (name: Photo, roughness: number, relief: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
    make(roughness, { ...surfaces[name], normalScale: new THREE.Vector2(relief, -relief), ...extra });
  if ('uMin' in light) models = relit(models, light);
  else for (const part of Object.values(models).flat()) if (!part.material.userData.lit) {
    lit(part.material, light);
    part.material.userData.lit = true;
  }
  return {
    boards: photo('boards', 1.05, 1), slate: photo('slate', 0.8, 1),
    wood: photo('wood', 0.85, 0.45), wall: photo('wall', 1, 0.7),
    cloth: photo('cloth', 1.35, 0.8, { side: THREE.DoubleSide }), wool: photo('wool', 1.5, 1, { side: THREE.DoubleSide }),
    carpet: photo('carpet', 1.15, 1, { side: THREE.DoubleSide }),
    tile: make(0.22, { map: tile.map, bumpMap: tile.bump, bumpScale: 0.8 }),
    matte: make(0.8), gloss: make(0.2),
    metal: make(0.3, { metalness: 0.75 }),
    skin: make(0.58),
    asphalt: photo('asphalt', 1.2, 1), pavement: photo('pavement', 1.05, 0.8), terrazzo: photo('terrazzo', 0.9, 0.3), brick: photo('brick', 1, 1), concrete: photo('concrete', 1, 0.5),
    oldBrick: photo('oldBrick', 1, 1), plaster: photo('plaster', 1, 0.8), cobbles: photo('cobbles', 1.1, 1),
    parquet: photo('parquet', 0.9, 0.8), oldBoards: photo('oldBoards', 1, 0.9), wallpaper: photo('wallpaper', 1.05, 0.8), grass: photo('grass', 1.3, 1), leaves: photo('leaves', 1.1, 1), workFloor: photo('workFloor', 1, 0.8),
    paint: make(0.42),
    glass: new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.14, roughness: 0.05, depthWrite: false }),
    models, under: (place) => createMaterials(place, library),
  };
}

/** The same models for another place. Only materials that are used there are made. */
function relit(models: Models, light: PlaceLight): Models {
  const own = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  return new Proxy(models, {
    get: (all, name) => all[name as ModelName]?.map(({ geometry, material }) => {
      let copy = own.get(material);
      if (!copy) own.set(material, copy = placeLit(material.clone(), light));
      return { geometry, material: copy };
    }),
  });
}

/** Plain stand-ins, so tests can build the apartment without a browser canvas. */
export function plainMaterials(): Materials {
  return { ...Object.fromEntries(NAMES.map((name) => [name, new THREE.MeshBasicMaterial({ name })])), models: null, under: plainMaterials } as unknown as Materials;
}
